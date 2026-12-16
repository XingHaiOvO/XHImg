import { useUrlTab } from './navigation';
import { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  Plus,
  Settings2,
  CloudUpload,
  Images,
  ListChecks,
  ArrowLeft,
  ChevronRight,
  RefreshCw,
  Folder,
  FolderInput,
  GalleryHorizontal,
  Clock3,
  CircleCheck,
  CircleHelp,
  CircleAlert,
  LoaderCircle,
  X,
  List,
  Cpu,
  ArrowRight,
  Eye,
  Layers,
} from 'lucide-react';
import { FolderOptions, folderRows, useWorkspace } from './AdminFolders';
import { api, json, useData, useAction, usePolling } from './api';
import { Select, Pagination, QueryFeedback, Button, Busy } from './components/ui';
import { PageHeading } from './Resources';
import { UploadCenter } from './components/UploadCenter';
import { Thumbnail } from './Public';
import { useActiveMarker } from './motion';
import { GalleryViewer, type ViewerSelection } from './GalleryViewer';
import { ManualClassification } from './ManualClassification';
const states = [
  { key: 'pending', label: '待分类', icon: Clock3 },
  { key: 'running', label: '进行中', icon: LoaderCircle },
  { key: 'completed', label: '已完成', icon: CircleCheck },
  { key: 'unmatched', label: '无法匹配', icon: CircleHelp },
  { key: 'failed', label: '失败', icon: CircleAlert },
];
const entries = [
  { key: 'upload', label: '上传中心', icon: CloudUpload },
  { key: 'manual', label: '手动任务', icon: Images },
  { key: 'all', label: '任务记录', icon: ListChecks },
];
function TaskStatus({ status }: { status: string }) {
  const info = states.find((item) => item.key === status);
  const label =
    status === 'pending'
      ? '等待分类'
      : status === 'completed'
        ? '已归档'
        : status === 'canceled'
          ? '已取消'
          : (info?.label ?? '未分类');
  return (
    <span className="organization-status" data-status={status}>
      {label}
    </span>
  );
}

export function Organization() {
  const marker = useActiveMarker();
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
    [preview, setPreview] = useState<ViewerSelection>(),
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
  const paths = new Map(
    folderRows(folders.data?.items ?? []).map(({ folder, path }) => [folder.id, path]),
  );
  const configured = config.data?.enabled && config.data?.model && config.data?.baseUrl;
  const hasTargets = config.data?.folderIds?.length > 0;
  const totals = stats.refreshError ? undefined : stats.data;
  const currentState = states.find((s) => s.key === tab);
  const count = (key: string) => (key === 'all' ? totals?.total : totals?.counts[key]);
  const hasJobs = !!(count('pending') || count('running'));
  useEffect(() => {
    setPage(1);
    setSelected([]);
    setReviewId('');
    setDestination('');
  }, [tab]);
  // The upload dashboard only needs counts. Refresh the shared list when opening it.
  useEffect(() => {
    if (tab === 'all') void result.reload();
  }, [tab, result.reload]);
  usePolling(
    tab === 'upload' ? stats.reload : reloadAll,
    tab !== 'manual' &&
      (hasJobs ||
        (!isEntry &&
          !!result.data?.items.some((item: any) =>
            ['pending', 'running'].includes(item.classificationStatus),
          ))),
  );
  useEffect(() => {
    if (!selected.length) setTarget('');
  }, [selected.length]);
  useEffect(() => {
    if (result.data && page > 1 && !result.data.items.length)
      setPage(Math.max(1, Math.ceil(result.data.total / 40)));
  }, [page, result.data]);
  const pageSelection = useRef<HTMLInputElement>(null);
  const items = result.data?.items ?? [];
  const selectedOnPage = items.filter((image: any) => selected.includes(image.id)).length;
  const allSelected = items.length > 0 && selectedOnPage === items.length;
  useEffect(() => {
    if (pageSelection.current)
      pageSelection.current.indeterminate = selectedOnPage > 0 && !allSelected;
  }, [selectedOnPage, allSelected, result.data, review]);
  const selectPage = (checked: boolean) =>
    setSelected((current) =>
      checked
        ? Array.from(new Set([...current, ...items.map((image: any) => image.id)])).slice(0, 100)
        : current.filter((id) => !items.some((image: any) => image.id === id)),
    );
  const active = items.find((item: any) => item.id === reviewId) ?? items[0];
  const show = (id: string) => {
    setReviewId(id);
    setDestination('');
  };
  const reviewList = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setDestination('');
    const list = reviewList.current;
    const current = list?.querySelector<HTMLElement>('.active');
    if (list && current) {
      const box = current.getBoundingClientRect(),
        frame = list.getBoundingClientRect();
      if (box.bottom > frame.bottom || box.top < frame.top) list.scrollTop += box.top - frame.top;
      if (box.right > frame.right || box.left < frame.left)
        list.scrollLeft += box.left - frame.left;
    }
  }, [active?.id, review]);
  const next = () => show(items[(items.indexOf(active) + 1) % items.length].id);
  const retry = (id: string) =>
    void action.run(async () => {
      await api('admin/classification', json('POST', { ids: [id] }));
      await reloadAll();
    }, '已安排整理');
  return (
    <div className="organization-page" data-view={tab}>
      <PageHeading
        title={tab === 'manual' ? '手动创建 AI 分类任务' : '智能整理'}
        description={
          tab === 'manual'
            ? '从已有图片中选择，每次最多整理 100 张。'
            : tab === 'upload'
              ? '按图片内容自动归档，也可以逐张确认归属。'
              : '查看分类进度，重试失败任务或手动调整图片归属。'
        }
      >
        <div className="button-row">
          <Button asChild variant="secondary">
            <Link to="/admin/settings?tab=ai" aria-label="模型配置" title="模型配置">
              <Settings2 size={16} />
              <span>模型配置</span>
            </Link>
          </Button>
          {tab === 'manual' ? (
            <Button
              variant="secondary"
              aria-label="返回智能整理"
              title="返回智能整理"
              onClick={() => setTab('all')}
            >
              <ArrowLeft size={16} />
              <span>返回智能整理</span>
            </Button>
          ) : (
            <Button onClick={() => setTab('manual')}>
              <Plus size={16} />
              新建 AI 分类任务
            </Button>
          )}
        </div>
      </PageHeading>
      <div className="organization-navigation">
        <div className="organization-switch" role="group" aria-label="整理入口">
          {entries.map(({ key, label, icon: Icon }) => {
            const current = tab === key || (!isEntry && key === 'all');
            return (
              <button
                key={key}
                ref={current ? marker : undefined}
                className={current ? 'active' : ''}
                aria-current={current ? 'page' : undefined}
                onClick={() => setTab(key)}
              >
                <Icon size={16} />
                {label}
              </button>
            );
          })}
        </div>
        {configured && tab !== 'manual' && (
          <span className="organization-model">
            <Cpu size={16} />
            <span title={config.data.model}>{config.data.model}</span>
            {hasTargets && <small>{config.data.folderIds.length} 个目标文件夹</small>}
          </span>
        )}
      </div>
      {config.error && <QueryFeedback query={config} />}
      {config.data && (!configured || !hasTargets) && (
        <div className="organization-model-note" role="status">
          <CircleAlert size={17} />
          <span>
            {!configured
              ? 'AI 分类尚未启用，仍可上传图片或人工归档。'
              : '尚未选择目标文件夹，AI 无法匹配归档位置。'}
          </span>
          <Link className="text-link" to="/admin/settings?tab=ai">
            去配置
            <ChevronRight size={14} />
          </Link>
        </div>
      )}
      {tab === 'upload' ? (
        <div className="organization-upload">
          <UploadCenter panel folders={folders.data?.items ?? []} onComplete={reloadAll} />
          <aside className="panel organization-overview">
            <header>
              <h2>整理概况</h2>
              <button
                className="icon-button"
                aria-label="刷新整理概况"
                title="刷新整理概况"
                disabled={stats.loading || stats.refreshing}
                onClick={() => void reloadAll()}
              >
                <RefreshCw size={16} />
              </button>
            </header>
            <button className="organization-total" onClick={() => setTab('all')}>
              <span>
                <strong>{count('all') ?? '—'}</strong> 张图片
              </span>
              <span>
                全部记录
                <ArrowRight size={15} />
              </span>
            </button>
            <div className="organization-distribution" aria-hidden="true">
              {states.map(({ key }) => (
                <span
                  key={key}
                  data-status={key}
                  style={{
                    width: totals?.total ? `${(100 * (count(key) ?? 0)) / totals.total}%` : '0%',
                  }}
                />
              ))}
            </div>
            {states.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                data-status={key}
                className="organization-metric"
                aria-label={key === 'failed' ? '失败任务' : label}
                onClick={() => setTab(key)}
              >
                <Icon size={17} />
                {label}
                <strong>{count(key) ?? '—'}</strong>
                <ChevronRight size={15} />
              </button>
            ))}
            {(stats.error || stats.refreshError) && <QueryFeedback query={stats} />}
          </aside>
        </div>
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
        <section className="panel organization-records">
          <nav className="tabs organization-filters" aria-label="整理任务状态">
            {[{ key: 'all', label: '全部', icon: Layers }, ...states].map(
              ({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  data-status={key}
                  className={tab === key ? 'active' : ''}
                  aria-current={tab === key ? 'page' : undefined}
                  aria-label={key === 'failed' ? '失败任务' : label}
                  onClick={() => setTab(key)}
                >
                  <Icon size={17} />
                  <span>{label}</span>
                  <strong>{count(key) ?? '—'}</strong>
                </button>
              ),
            )}
          </nav>
          <header className="records-heading">
            <h2>{currentState ? currentState.label + '任务' : '全部任务'}</h2>
            <button
              className="icon-button"
              title="刷新任务记录"
              aria-label="刷新任务记录"
              disabled={result.loading || result.refreshing || action.pending}
              onClick={() => void reloadAll()}
            >
              <RefreshCw size={16} />
            </button>
            <Button
              variant="secondary"
              className="review-switch"
              aria-pressed={review}
              disabled={!items.length && !review}
              onClick={() => setReview(!review)}
            >
              {review ? <List size={16} /> : <GalleryHorizontal size={16} />}
              {review ? '批量列表' : '逐张整理'}
            </Button>
          </header>
          {selected.length > 0 && !review && (
            <div className="organization-batch">
              <strong>已选 {selected.length} / 100</strong>
              <button
                className="icon-button"
                aria-label="取消选择"
                title="取消选择"
                disabled={action.pending}
                onClick={() => setSelected([])}
              >
                <X size={16} />
              </button>
              <Button
                variant="secondary"
                disabled={action.pending || !configured}
                onClick={() =>
                  void action.run(async () => {
                    await api('admin/classification', json('POST', { ids: selected }));
                    await reloadAll();
                    setSelected([]);
                  }, '已安排重新整理')
                }
              >
                <RefreshCw size={15} />
                重新整理
              </Button>
              <Select
                aria-label="人工归档目标"
                disabled={action.pending}
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              >
                <option value="">选择目标文件夹</option>
                <FolderOptions folders={folders.data?.items ?? []} />
              </Select>
              <Button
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
                <FolderInput size={16} />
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
            <div className="review-panel">
              <div className="review-list" ref={reviewList}>
                {items.map((image: any) => (
                  <div key={image.id} className={active.id === image.id ? 'active' : ''}>
                    <Thumbnail
                      image={image}
                      actionLabel={`选择查看 ${image.name}`}
                      onClick={() => show(image.id)}
                    />
                    <button
                      aria-current={active.id === image.id ? 'true' : undefined}
                      onClick={() => show(image.id)}
                    >
                      <strong title={image.name}>{image.name}</strong>
                      <TaskStatus status={image.classificationStatus} />
                    </button>
                  </div>
                ))}
              </div>
              <div className="review-body">
                <div className="review-heading">
                  <h2 title={active.name}>{active.name}</h2>
                  <small>
                    {items.indexOf(active) + 1} / {items.length}
                  </small>
                  <Button
                    variant="ghost"
                    disabled={items.length < 2 || action.pending}
                    onClick={next}
                  >
                    下一张
                    <ChevronRight size={15} />
                  </Button>
                </div>
                <Thumbnail
                  image={active}
                  onClick={() => setPreview({ items, initialIndex: items.indexOf(active) })}
                />
                <div className="review-details">
                  <TaskStatus status={active.classificationStatus} />
                  {active.width && active.height && (
                    <span>
                      {active.width} × {active.height}
                    </span>
                  )}
                  <span>
                    <Folder size={15} />
                    {paths.get(active.folderId) ?? '未分类'}
                  </span>
                </div>
                {active.error && <p className="form-error">{active.error}</p>}
                {active.publicationHold && <p>等待完成，暂不公开</p>}
                <div className="button-row">
                  <Select
                    aria-label="归档到文件夹"
                    disabled={action.pending}
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                  >
                    <option value="">选择目标文件夹</option>
                    <FolderOptions folders={folders.data?.items ?? []} />
                  </Select>
                  <Button
                    variant="secondary"
                    disabled={action.pending || !configured}
                    onClick={() => retry(active.id)}
                  >
                    <RefreshCw size={15} />
                    重新整理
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
                    <FolderInput size={16} />
                    确认归档
                  </Button>
                </div>
              </div>
            </div>
          ) : items.length ? (
            <table className="organization-table" aria-label="整理任务">
              <thead>
                <tr>
                  <th>
                    <label>
                      <input
                        ref={pageSelection}
                        type="checkbox"
                        aria-label="全选本页整理任务"
                        checked={allSelected}
                        disabled={action.pending || (!selectedOnPage && selected.length >= 100)}
                        onChange={(e) => selectPage(e.target.checked)}
                      />
                      <span>全选本页</span>
                    </label>
                  </th>
                  <th>图片</th>
                  <th>当前文件夹</th>
                  <th>整理状态</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {items.map((image: any) => {
                  const checked = selected.includes(image.id);
                  const path = paths.get(image.folderId) ?? '未分类';
                  return (
                    <tr key={image.id} className={checked ? 'is-selected' : ''}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`选择 ${image.name}`}
                          checked={checked}
                          disabled={action.pending || (!checked && selected.length >= 100)}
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
                          <Thumbnail
                            image={image}
                            actionLabel={`预览 ${image.name}`}
                            onClick={() =>
                              setPreview({ items, initialIndex: items.indexOf(image) })
                            }
                          />
                          <div>
                            <strong title={image.name}>{image.name}</strong>
                            <small>
                              {image.format?.toUpperCase()}
                              {image.width && image.height && ` · ${image.width} × ${image.height}`}
                            </small>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="organization-folder">
                          <Folder size={15} />
                          <span title={path}>{path}</span>
                        </div>
                      </td>
                      <td>
                        <TaskStatus status={image.classificationStatus} />
                        {image.error && <small className="organization-error">{image.error}</small>}
                        {image.publicationHold && <small>等待完成，暂不公开</small>}
                      </td>
                      <td>
                        <div className="organization-actions">
                          <Button
                            variant="ghost"
                            onClick={() => {
                              show(image.id);
                              setReview(true);
                            }}
                          >
                            <Eye size={15} />
                            查看
                          </Button>
                          <Button
                            variant="ghost"
                            className={
                              image.classificationStatus === 'failed' ? 'record-retry' : ''
                            }
                            disabled={action.pending || !configured}
                            onClick={() => retry(image.id)}
                          >
                            <RefreshCw size={14} />
                            {image.classificationStatus === 'failed' ? '重试' : '重新整理'}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <div className="empty">
              <Sparkles size={32} />
              <h3>{tab === 'all' ? '这里还没有整理任务。' : `暂无“${currentState?.label}”任务`}</h3>
              {tab === 'all' ? (
                <Button variant="secondary" onClick={() => setTab('manual')}>
                  选择已有图片
                </Button>
              ) : (
                <Button variant="secondary" onClick={() => setTab('all')}>
                  查看全部记录
                </Button>
              )}
            </div>
          )}
          <Pagination total={result.data?.total ?? 0} page={page} onChange={setPage} />
        </section>
      )}
      {preview && (
        <GalleryViewer
          {...preview}
          folders={folders.data?.items}
          close={() => setPreview(undefined)}
        />
      )}
    </div>
  );
}
