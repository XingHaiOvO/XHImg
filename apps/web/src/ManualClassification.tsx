import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Play, Images } from 'lucide-react';
import { api, json, useData, useAction, useNotice } from './api';
import {
  Select,
  Pagination,
  QueryFeedback,
  ActionFeedback,
  Button,
  Busy,
  Field,
} from './components/ui';
import type { ImageInfo } from '../../../packages/shared/src/index';
import { Thumbnail, Preview } from './Public';
import { FolderOptions } from './AdminFolders';

const available = (image: ImageInfo) =>
  image.state === 'ready' &&
  !['pending', 'processing'].includes(image.processingStatus ?? '') &&
  !['pending', 'running'].includes(image.classificationStatus ?? '');
export function ManualClassification({
  folders,
  config,
  onQueued,
}: {
  folders: any[];
  config: ReturnType<typeof useData<any>>;
  onQueued: () => void;
}) {
  const [preview, setPreview] = useState<ImageInfo>();
  const [folder, setFolder] = useState('uncategorized'),
    [search, setSearch] = useState(''),
    [page, setPage] = useState(1),
    [selected, setSelected] = useState<string[]>([]);
  const result = useData<{ items: ImageInfo[]; total: number }>(
    `admin/images?${new URLSearchParams({ mediaType: 'image', folderId: folder, search, page: String(page) })}`,
  );
  const action = useAction(),
    notice = useNotice();
  const items: ImageInfo[] = result.data?.items ?? [],
    eligible = items.filter(available);
  const reset = () => {
    setPage(1);
    setSelected([]);
  };
  return (
    <div className="manual-classification">
      <section className="panel manual-source">
        <h2>选择已有图片</h2>
        <p className="muted">
          选择已有图片，使用当前模型自动整理到允许的目标文件夹。每次最多100张，正在处理或整理的图片会跳过。
        </p>
        <div className="form-grid">
          <Field label="来源文件夹" hint="只显示当前文件夹，不包含子文件夹。">
            <Select
              value={folder}
              disabled={action.pending}
              onChange={(e) => {
                setFolder(e.target.value);
                reset();
              }}
            >
              <FolderOptions folders={folders} />
            </Select>
          </Field>
          <Field label="搜索已有图片">
            <input
              value={search}
              disabled={action.pending}
              maxLength={120}
              placeholder="图片名称或标签"
              onChange={(e) => {
                setSearch(e.target.value);
                reset();
              }}
            />
          </Field>
        </div>
        {config.error && <QueryFeedback query={config} />}
        {config.data && !config.data.enabled && (
          <p className="muted">
            请先在<Link to="/admin/settings?tab=ai">模型配置</Link>中启用 AI 整理。
          </p>
        )}
        <div className="manual-actions">
          <Button
            variant="secondary"
            disabled={result.loading || !!result.error || !eligible.length || action.pending}
            onClick={() =>
              setSelected(
                [...new Set([...selected, ...eligible.map((image) => image.id)])].slice(0, 100),
              )
            }
          >
            选中本页可整理图片
          </Button>
          <small>共 {result.data?.total ?? 0} 张</small>
        </div>
      </section>
      <aside className="panel manual-summary">
        <div className="section-heading">
          <h2>任务概览</h2>
          <Link to="/admin/settings?tab=ai">模型配置</Link>
        </div>
        <p>分类模型　{config.data?.model || '未配置'}</p>
        <div className="manual-actions">
          <Button
            variant="ghost"
            disabled={!selected.length || action.pending}
            onClick={() => setSelected([])}
          >
            清空选择
          </Button>
          <span className="manual-selection-count">已选 {selected.length} / 100</span>
        </div>
        <div className="selected-strip">
          {items
            .filter((image) => selected.includes(image.id))
            .slice(0, 6)
            .map((image) => (
              <Thumbnail key={image.id} image={image} onClick={() => setPreview(image)} />
            ))}
          {!selected.length && <small>请先选择图片</small>}
        </div>
        <p className="muted">分类完成后将自动归档。处理中的图片会跳过。</p>
        <Button
          className="manual-execute"
          disabled={!selected.length || !config.data?.enabled || action.pending}
          onClick={() =>
            void action.run(async () => {
              const receipt = await api(
                'admin/classification',
                json('POST', { ids: selected, skipUnavailable: true }),
              );
              setSelected([]);
              notice(
                `已安排 ${receipt.queued} 张图片整理${receipt.skipped ? `，跳过 ${receipt.skipped} 张不可用或正在执行的图片` : ''}`,
              );
              if (receipt.queued) onQueued();
              else await result.reload();
            }, '')
          }
        >
          <Play size={15} />
          执行整理
        </Button>
      </aside>
      <section className="manual-results">
        <ActionFeedback action={action} />
        <QueryFeedback query={result} backgroundOnly />
        {result.loading ? (
          <Busy />
        ) : result.error ? (
          <QueryFeedback query={result} />
        ) : items.length ? (
          <div className="image-grid manual-grid">
            {items.map((image) => (
              <article
                key={image.id}
                className={'image-card ' + (selected.includes(image.id) ? 'selected' : '')}
              >
                <div className="image-card-top">
                  <Thumbnail
                    image={{ ...image, width: 3, height: 2 }}
                    onClick={() => setPreview(image)}
                  />
                  <input
                    type="checkbox"
                    aria-label={`选择 ${image.name}`}
                    checked={selected.includes(image.id)}
                    disabled={
                      !available(image) ||
                      action.pending ||
                      (!selected.includes(image.id) && selected.length >= 100)
                    }
                    onChange={(e) =>
                      setSelected(
                        e.target.checked
                          ? [...selected, image.id]
                          : selected.filter((id) => id !== image.id),
                      )
                    }
                  />
                </div>
                <div className="image-card-meta">
                  <strong>{image.name}</strong>
                  <small>
                    {image.width} × {image.height} · {image.format.toUpperCase()}
                  </small>
                  <small>
                    {!available(image)
                      ? '处理中或暂不可用'
                      : image.classificationStatus === 'skipped'
                        ? '尚未分类'
                        : '可重新整理'}
                  </small>
                  <small>{folders.find((f) => f.id === image.folderId)?.name}</small>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty">
            <Images size={32} />
            <h3>没有符合条件的图片。</h3>
            <p>更换文件夹或搜索内容后再选择。</p>
            <Button asChild variant="secondary">
              <Link to="/admin/organize">去上传</Link>
            </Button>
          </div>
        )}
        {(result.data?.total ?? 0) > 40 && (
          <fieldset className="pagination-guard" disabled={action.pending || result.loading}>
            <Pagination total={result.data?.total ?? 0} page={page} onChange={setPage} />
          </fieldset>
        )}
      </section>
      <Preview image={preview} close={() => setPreview(undefined)} />
    </div>
  );
}
