import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Play,
  Images,
  Cpu,
  Folder,
  ListChecks,
  Search,
  X,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Sparkles,
} from 'lucide-react';
import { api, json, useData, useAction, useNotice } from './api';
import { Select, Pagination, QueryFeedback, ActionFeedback, Button, Busy } from './components/ui';
import type { ImageInfo } from '../../../packages/shared/src/index';
import { Thumbnail } from './Public';
import { GalleryViewer, type ViewerSelection } from './GalleryViewer';
import { FolderOptions, folderRows } from './AdminFolders';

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
  const [preview, setPreview] = useState<ViewerSelection>();
  const [expanded, setExpanded] = useState(false);
  const [folder, setFolder] = useState('uncategorized'),
    [search, setSearch] = useState(''),
    [page, setPage] = useState(1),
    [selected, setSelected] = useState<ImageInfo[]>([]);
  const ids = new Set(selected.map((image) => image.id));
  const targets = folderRows(folders).filter(({ folder }) =>
    config.data?.folderIds?.includes(folder.id),
  );
  const result = useData<{ items: ImageInfo[]; total: number }>(
    `admin/images?${new URLSearchParams({ mediaType: 'image', folderId: folder, search, page: String(page) })}`,
  );
  const action = useAction(),
    notice = useNotice();
  const items: ImageInfo[] = result.data?.items ?? [],
    eligible = items.filter(available);
  const remaining = eligible.filter((image) => !ids.has(image.id));
  const atLimit = selected.length >= 100;
  const clearPage = remaining.length < eligible.length && (!remaining.length || atLimit);
  const remove = (id: string) =>
    setSelected((current) => current.filter((image) => image.id !== id));
  const reset = () => {
    setPage(1);
    setSelected([]);
    setExpanded(false);
  };
  const togglePage = () => {
    if (clearPage) {
      const onPage = new Set(eligible.map((image) => image.id));
      setSelected(selected.filter((image) => !onPage.has(image.id)));
    } else setSelected([...selected, ...remaining].slice(0, 100));
  };
  const destinations = (
    <details>
      <summary>
        <Folder size={16} />
        目标文件夹<strong>{targets.length} 个</strong>
        <ChevronDown size={15} aria-hidden="true" />
      </summary>
      {targets.map(({ folder, path }) => (
        <span key={folder.id}>{path}</span>
      ))}
      <Link className="text-link" to="/admin/settings?tab=ai">
        调整目标文件夹
      </Link>
    </details>
  );
  return (
    <div className="manual-classification">
      <section className="panel manual-source">
        <header>
          <h2>
            <Images size={18} />
            选择已有图片
          </h2>
          <Button
            variant="ghost"
            aria-label={clearPage ? '取消本页选择' : '选中本页可整理图片'}
            disabled={
              result.loading ||
              !!result.error ||
              !eligible.length ||
              (!clearPage && atLimit) ||
              action.pending
            }
            onClick={togglePage}
          >
            <ListChecks size={16} />
            {clearPage ? '取消本页' : '全选本页'}
          </Button>
        </header>
        <div className="manual-filters">
          <Select
            aria-label="来源文件夹"
            title="来源文件夹"
            value={folder}
            disabled={action.pending}
            onChange={(e) => {
              setFolder(e.target.value);
              reset();
            }}
          >
            <FolderOptions folders={folders} />
          </Select>
          <label className="folder-search">
            <Search size={16} />
            <input
              aria-label="搜索已有图片"
              type="search"
              value={search}
              disabled={action.pending}
              maxLength={120}
              placeholder="搜索图片名称或标签"
              onChange={(e) => {
                setSearch(e.target.value);
                reset();
              }}
            />
          </label>
        </div>
        <div className="manual-totals">
          <span>
            共 {result.data?.total ?? '—'} 张 · 本页可选 {eligible.length} 张
          </span>
          <span>不含子文件夹</span>
        </div>
        <div className="manual-model">{destinations}</div>
        <ActionFeedback action={action} />
        <QueryFeedback query={result} backgroundOnly />
        {result.loading ? (
          <Busy />
        ) : result.error ? (
          <QueryFeedback query={result} />
        ) : items.length ? (
          <div className="image-grid manual-grid">
            {items.map((image, index) => {
              const checked = ids.has(image.id);
              const ready = available(image);
              const status = !ready
                ? image.classificationStatus === 'running'
                  ? '整理中'
                  : image.classificationStatus === 'pending'
                    ? '等待整理'
                    : '暂不可用'
                : image.classificationStatus === 'skipped'
                  ? '尚未分类'
                  : image.classificationStatus === 'failed'
                    ? '上次失败'
                    : image.classificationStatus === 'unmatched'
                      ? '无法匹配'
                      : '可重新整理';
              return (
                <article
                  key={image.id}
                  className={'image-card ' + (checked ? 'selected' : '')}
                  data-unavailable={!ready}
                >
                  <div className="image-card-top">
                    <Thumbnail
                      image={image}
                      actionLabel={`预览 ${image.name}`}
                      onClick={() => setPreview({ items, initialIndex: index })}
                    />
                    <span className="manual-state">{status}</span>
                    <Maximize2 size={15} aria-hidden="true" />
                  </div>
                  <label className="image-card-meta">
                    <input
                      type="checkbox"
                      aria-label={`选择 ${image.name}`}
                      checked={checked}
                      disabled={!ready || action.pending || (!checked && atLimit)}
                      onChange={(e) =>
                        e.target.checked ? setSelected([...selected, image]) : remove(image.id)
                      }
                    />
                    <span>
                      <strong title={image.name}>{image.name}</strong>
                      <small>
                        {image.width} × {image.height} · {image.format.toUpperCase()}
                      </small>
                    </span>
                  </label>
                </article>
              );
            })}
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
      <aside className="panel manual-summary">
        <div className="manual-model">
          <h2>
            <Sparkles size={18} />
            任务概览
          </h2>
          <p>
            <Cpu size={16} />
            分类模型<strong title={config.data?.model}>{config.data?.model || '未配置'}</strong>
          </p>
          {destinations}
        </div>
        <div className="manual-actions">
          <strong>已选 {selected.length} / 100</strong>
          <button
            className="manual-toggle"
            disabled={!selected.length}
            aria-expanded={expanded && !!selected.length}
            aria-controls="selected-images"
            onClick={() => setExpanded(!expanded)}
          >
            已选 {selected.length} / 100
            <ChevronUp size={14} />
          </button>
          <Button
            variant="ghost"
            disabled={!selected.length || action.pending}
            onClick={() => {
              setSelected([]);
              setExpanded(false);
            }}
          >
            清空选择
          </Button>
        </div>
        <div
          className="selected-strip"
          id="selected-images"
          data-expanded={expanded && !!selected.length}
        >
          {selected.map((image, index) => (
            <div key={image.id}>
              <Thumbnail
                image={image}
                actionLabel={`预览已选图片 ${image.name}`}
                onClick={() => setPreview({ items: selected, initialIndex: index })}
              />
              <span title={image.name}>{image.name}</span>
              <button
                className="icon-button"
                aria-label={`移除已选图片 ${image.name}`}
                title="移出本次任务"
                disabled={action.pending}
                onClick={() => remove(image.id)}
              >
                <X size={15} />
              </button>
            </div>
          ))}
          {!selected.length && (
            <small>
              <Images size={22} />
              点击图片预览，勾选文件名添加到任务
            </small>
          )}
        </div>
        <p className="muted">匹配成功后自动归档，处理中的图片会跳过。</p>
        <Button
          className="manual-execute"
          disabled={!selected.length || !config.data?.enabled || action.pending}
          onClick={() =>
            void action.run(async () => {
              const receipt = await api(
                'admin/classification',
                json('POST', { ids: [...ids], skipUnavailable: true }),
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
      {preview && (
        <GalleryViewer {...preview} folders={folders} close={() => setPreview(undefined)} />
      )}
    </div>
  );
}
