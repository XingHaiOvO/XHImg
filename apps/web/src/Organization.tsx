import { useUrlTab } from './navigation';
import { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Plus, Settings2 } from 'lucide-react';
import { FolderOptions, useWorkspace } from './AdminFolders';
import { api, json, useData, useAction, usePolling } from './api';
import { Select, Pagination, QueryFeedback, Button, Busy } from './components/ui';
import { PageHeading } from './Resources';
import { UploadCenter } from './components/UploadCenter';
import { Thumbnail, Preview } from './Public';
import { ManualClassification } from './ManualClassification';
export function Organization() {
  const [tab, setTab] = useUrlTab(
      ['upload', 'manual', 'pending', 'running', 'completed', 'unmatched', 'failed', 'all'],
      'upload',
    ),
    [selected, setSelected] = useState<string[]>([]),
    [target, setTarget] = useState(''),
    [page, setPage] = useState(1),
    { folders } = useWorkspace(),
    [review, setReview] = useState(false),
    [reviewId, setReviewId] = useState(''),
    [destination, setDestination] = useState(''),
    config = useData('admin/ai'),
    [preview, setPreview] = useState<any>(),
    action = useAction();
  const result = useData(
    `admin/classification?status=${['upload', 'manual'].includes(tab) ? 'all' : tab}&page=${page}`,
  );
  const stats = useData<{ counts: Record<string, number>; total: number }>(
    'admin/classification/stats',
  );
  const reloadAll = useCallback(async () => {
    await Promise.all([result.reload(), stats.reload(), folders.reload()]);
  }, [result.reload, stats.reload, folders.reload]);
  const isEntry = ['upload', 'manual'].includes(tab);
  const statusClass = (status: string) =>
    ({
      completed: 'organization-status-completed',
      failed: 'organization-status-failed',
      pending: 'organization-status-active',
      running: 'organization-status-active',
      canceled: 'organization-status-neutral',
      skipped: 'organization-status-neutral',
    })[status] ?? 'organization-status-neutral';
  useEffect(() => {
    setPage(1);
    setSelected([]);
    setReviewId('');
    setDestination('');
  }, [tab]);
  usePolling(
    reloadAll,
    !['upload', 'manual'].includes(tab) &&
      !!result.data?.items.some((item: any) =>
        ['pending', 'running'].includes(item.classificationStatus),
      ),
  );
  const labels: Record<string, string> = {
    pending: '待分类',
    running: '进行中',
    completed: '已完成',
    unmatched: '无法匹配',
    failed: '失败',
    canceled: '已取消',
    skipped: '未分类',
  };
  const pageSelection = useRef<HTMLInputElement>(null);
  const mobileSelection = useRef<HTMLInputElement>(null);
  const items = result.data?.items ?? [];
  const selectedOnPage = items.filter((image: any) => selected.includes(image.id)).length;
  const allSelected = items.length > 0 && selectedOnPage === items.length;
  useEffect(() => {
    for (const checkbox of [pageSelection.current, mobileSelection.current])
      if (checkbox) checkbox.indeterminate = selectedOnPage > 0 && !allSelected;
  }, [selectedOnPage, allSelected, result.data]);
  const selectPage = (checked: boolean) =>
    setSelected((current) =>
      checked
        ? Array.from(new Set([...current, ...items.map((image: any) => image.id)]))
        : current.filter((id) => !items.some((image: any) => image.id === id)),
    );
  const active = items.find((item: any) => item.id === reviewId) ?? items[0];
  const show = (id: string) => {
    setReviewId(id);
    setDestination('');
  };
  const next = () => show(items[(items.indexOf(active) + 1) % items.length].id);
  const retry = (id: string) =>
    void action.run(async () => {
      await api('admin/classification', json('POST', { ids: [id] }));
      await reloadAll();
    }, '已安排整理');
  return (
    <div className="organization-page">
      <PageHeading title={tab === 'manual' ? '手动创建 AI 分类任务' : '智能整理'}>
        <div className="button-row">
          <Button asChild variant="secondary">
            <Link to="/admin/settings?tab=ai">
              <Settings2 size={16} />
              模型配置
            </Link>
          </Button>
          {tab === 'manual' ? (
            <Button variant="secondary" onClick={() => setTab('all')}>
              返回智能整理
            </Button>
          ) : (
            <Button onClick={() => setTab('manual')}>
              <Plus size={16} />
              新建 AI 分类任务
            </Button>
          )}
        </div>
      </PageHeading>
      {config.data && (!config.data.enabled || !config.data.model || !config.data.baseUrl) && (
        <div className="organization-model-note" role="status">
          <span>尚未配置模型，整理任务不会自动执行</span>
          <Link className="text-link" to="/admin/settings?tab=ai">
            去配置
          </Link>
        </div>
      )}
      <div className="organization-navigation">
        <div className="organization-switch" role="group" aria-label="整理入口">
          {[
            ['upload', '上传中心'],
            ['manual', '手动任务'],
            ['all', '任务记录'],
          ].map(([key, label]) => (
            <button
              key={key}
              className={tab === key ? 'active' : ''}
              aria-current={tab === key ? 'page' : undefined}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === 'upload' && (stats.data?.total ?? 0) > 0 && (
          <div className="organization-records">
            <span>已有 {stats.data!.total} 张整理记录</span>
            <button type="button" className="text-link" onClick={() => setTab('all')}>
              查看
            </button>
          </div>
        )}
      </div>
      <nav className="tabs organization-filters" aria-label="整理任务状态">
        {['pending', 'running', 'completed', 'unmatched', 'failed', 'all'].map((key) => {
          const count =
            stats.error || stats.refreshError
              ? undefined
              : key === 'all'
                ? stats.data?.total
                : stats.data?.counts?.[key];
          return (
            <button
              key={key}
              className={tab === key ? 'active' : ''}
              aria-current={tab === key ? 'page' : undefined}
              aria-label={key === 'all' ? '全部' : key === 'failed' ? '失败任务' : labels[key]}
              onClick={() => setTab(key)}
            >
              {key === 'all' ? '全部' : labels[key]}
              {count != null && (
                <span
                  className={
                    'organization-count ' + (key === 'failed' && count > 0 ? 'failed' : '')
                  }
                  aria-label={`${count} 项`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
        {!isEntry && (
          <button
            className="review-switch"
            aria-pressed={review}
            onClick={() => setReview(!review)}
          >
            {review ? '批量列表' : '逐张整理'}
          </button>
        )}
      </nav>
      {tab === 'upload' ? (
        <UploadCenter panel folders={folders.data?.items ?? []} onComplete={reloadAll} />
      ) : tab === 'manual' ? (
        folders.error ? (
          <QueryFeedback query={folders} />
        ) : folders.loading ? (
          <Busy />
        ) : (
          <ManualClassification
            folders={folders.data?.items ?? []}
            config={config}
            onQueued={() => {
              void reloadAll();
              setTab('pending');
            }}
          />
        )
      ) : (
        <>
          {selected.length > 0 && (
            <div className="selection-bar">
              <span>已选 {selected.length} 张</span>
              <Button
                variant="secondary"
                disabled={action.pending}
                onClick={() =>
                  void action.run(async () => {
                    await api('admin/classification', json('POST', { ids: selected }));
                    await reloadAll();
                    setSelected([]);
                  }, '已安排重新整理')
                }
              >
                重新整理
              </Button>
              <Select
                aria-label="人工归档目标"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              >
                <option value="">选择目标文件夹</option>
                <FolderOptions folders={folders.data?.items ?? []} />
              </Select>
              <Button
                variant="secondary"
                disabled={!target || action.pending}
                onClick={() =>
                  void action.run(async () => {
                    await api(
                      'admin/images/batch',
                      json('POST', { ids: selected, action: 'move', folderId: target }),
                    );
                    await reloadAll();
                    setSelected([]);
                  }, '已人工归档')
                }
              >
                人工归档
              </Button>
            </div>
          )}
          <QueryFeedback query={{ ...result, reload: reloadAll }} backgroundOnly />
          {result.loading && !result.data ? (
            <Busy />
          ) : result.error ? (
            <QueryFeedback query={{ ...result, reload: reloadAll }} />
          ) : active && review ? (
            <div className="review-panel panel">
              <div className="review-list">
                {items.map((image: any) => (
                  <div key={image.id} className={active.id === image.id ? 'active' : ''}>
                    <Thumbnail image={image} onClick={() => show(image.id)} />
                    <button onClick={() => show(image.id)}>
                      <strong>{image.name}</strong>
                      <small>{labels[image.classificationStatus]}</small>
                    </button>
                  </div>
                ))}
              </div>
              <div className="review-body">
                <Thumbnail image={active} onClick={() => setPreview(active)} />
                <h2>{active.name}</h2>
                <p className="muted">
                  {active.width} × {active.height} · 当前文件夹{' '}
                  {folders.data?.items.find((f) => f.id === active.folderId)?.name ?? '未分类'}
                </p>
                {active.error && <p className="form-error">{active.error}</p>}
                {active.publicationHold && <p>等待完成，暂不公开</p>}
                <div className="button-row">
                  <Select
                    aria-label="归档到文件夹"
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                  >
                    <option value="">选择目标文件夹</option>
                    <FolderOptions folders={folders.data?.items ?? []} />
                  </Select>
                  <Button
                    variant="secondary"
                    disabled={action.pending}
                    onClick={() => retry(active.id)}
                  >
                    重新整理
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={items.length < 2 || action.pending}
                    onClick={next}
                  >
                    下一张
                  </Button>
                  <Button
                    disabled={!destination || action.pending}
                    onClick={() =>
                      void action.run(async () => {
                        await api(
                          'admin/images/batch',
                          json('POST', { ids: [active.id], action: 'move', folderId: destination }),
                        );
                        next();
                        await reloadAll();
                      }, '已归档')
                    }
                  >
                    确认归档
                  </Button>
                </div>
              </div>
            </div>
          ) : result.data?.items.length ? (
            <div className="panel table-wrap">
              <label className="organization-select-mobile">
                <input
                  ref={mobileSelection}
                  type="checkbox"
                  aria-label="全选本页整理任务"
                  checked={allSelected}
                  onChange={(e) => selectPage(e.target.checked)}
                />
                全选本页
              </label>
              <table className="organization-table organization-task-table">
                <thead>
                  <tr>
                    <th>
                      <input
                        ref={pageSelection}
                        type="checkbox"
                        aria-label="全选本页整理任务"
                        checked={allSelected}
                        onChange={(e) => selectPage(e.target.checked)}
                      />
                    </th>
                    <th>图片</th>
                    <th>状态</th>

                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {result.data.items.map((image: any) => (
                    <tr key={image.id}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`选择 ${image.name}`}
                          checked={selected.includes(image.id)}
                          onChange={(e) =>
                            setSelected(
                              e.target.checked
                                ? [...selected, image.id]
                                : selected.filter((id) => id !== image.id),
                            )
                          }
                        />
                      </td>
                      <td>
                        <div className="organization-image">
                          <div className="organization-thumbnail">
                            <Thumbnail
                              image={{ ...image, width: 1, height: 1 }}
                              actionLabel={`预览 ${image.name}`}
                              onClick={() => setPreview(image)}
                            />
                          </div>
                          <div className="organization-image-info">
                            <strong title={`${image.name} · ${image.id}`}>{image.name}</strong>
                            <small>
                              {folders.data?.items.find(
                                (folder: any) => folder.id === image.folderId,
                              )?.name ?? '未分类'}
                            </small>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span
                          className={`organization-status ${statusClass(image.classificationStatus)}`}
                        >
                          {image.classificationStatus === 'pending'
                            ? '等待分类'
                            : image.classificationStatus === 'completed'
                              ? '已归档'
                              : (labels[image.classificationStatus] ?? image.classificationStatus)}
                        </span>
                        {image.error && <small>{image.error}</small>}
                        {image.publicationHold && <small>等待完成，暂不公开</small>}
                      </td>

                      <td>
                        <div className="button-row">
                          <Button
                            variant="ghost"
                            className="organization-retry"
                            disabled={action.pending}
                            onClick={() => retry(image.id)}
                          >
                            重新整理
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">
              <Sparkles size={32} />
              <h3>这里还没有整理任务。</h3>
              <p>配置模型和目标文件夹后，从上传中心开始整理。</p>
            </div>
          )}
          <Pagination total={result.data?.total ?? 0} page={page} onChange={setPage} />
        </>
      )}
      <Preview image={preview} close={() => setPreview(undefined)} />
    </div>
  );
}
