import { useState, useEffect, useRef, useId, lazy, Suspense } from 'react';
import { useSearchParams, Link, useNavigate } from 'react-router-dom';
const MigrationCreateDialog = lazy(() =>
  import('./StorageMigrations').then((module) => ({ default: module.MigrationCreateDialog })),
);
import {
  Activity,
  CalendarDays,
  HardDrive,
  LayoutGrid,
  List,
  FolderPlus,
  Folder,
  ChevronUp,
  ChevronDown,
  ArrowUp,
  Code2,
  Search,
  Settings2,
  ShieldCheck,
  FolderOpen,
  Upload,
  Images,
  LockKeyhole,
  Globe,
  Trash2,
  RotateCcw,
  Copy,
  RefreshCw,
  ArrowUpRight,
  AlertTriangle,
  X,
  Pencil,
} from 'lucide-react';
import { api, json, useData, useAction, useNotice, bytes, copy, absolute } from './api';
import {
  Select,
  Pagination,
  QueryFeedback,
  useConfirm,
  ActionFeedback,
  Button,
  Field,
  Modal,
  Busy,
} from './components/ui';
import { Thumbnail } from './Public';
import { FolderOptions, FolderTree, folderColor, folderRows, useWorkspace } from './AdminFolders';
import { useActiveMarker } from './motion';
import { SiteIllustration } from './site-settings';
import { GalleryViewer, type ViewerSelection } from './GalleryViewer';
import type { ImageInfo } from '../../../packages/shared/src/index';

import { useImageSource } from './image-links';
import { UploadCenter } from './components/UploadCenter';
import { ProcessingEditor, processingDefaults } from './components/ProcessingEditor';
import { Check } from './components/ui';
export function PageHeading({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="section-heading">
      <div>
        <h1>{title}</h1>
        {description && <p className="muted">{description}</p>}
      </div>
      {children}
    </div>
  );
}
function relativeTime(timestamp: number) {
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes} 分钟前`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} 小时前`;
  if (minutes < 43200) return `${Math.floor(minutes / 1440)} 天前`;
  return new Date(timestamp).toLocaleDateString('zh-CN');
}
export function Overview() {
  const { folders, username, createFolder } = useWorkspace();
  const [upload, setUpload] = useState(false),
    [viewer, setViewer] = useState<ViewerSelection>();
  const rows = folderRows(folders.data?.items ?? []);
  const today = new Date(),
    hour = today.getHours();
  const greeting =
    hour < 6
      ? '凌晨好'
      : hour < 12
        ? '上午好'
        : hour < 14
          ? '中午好'
          : hour < 18
            ? '下午好'
            : '晚上好';
  const { data, error, loading, reload, refreshError, refreshing } = useData('admin/overview'),
    action = useAction();
  if (loading) return <Busy />;
  if (error) return <QueryFeedback query={{ error, reload }} />;
  // The overview endpoint returns only the latest 20 jobs; this count covers that subset.
  const failed = data.jobs.filter((job: any) => job.state === 'failed').length;
  return (
    <>
      <div className="panel overview-hero">
        <div className="welcome">
          <div>
            <CalendarDays size={15} />
            {today.toLocaleDateString('zh-CN', { dateStyle: 'full' })}
          </div>
          <h1 aria-label="概览">
            {greeting}，{username}
          </h1>
          <div className="button-row">
            <Button onClick={() => setUpload(true)}>
              <Upload size={16} />
              上传图片
            </Button>
            <Button variant="secondary" onClick={createFolder}>
              <FolderPlus size={16} />
              新建文件夹
            </Button>
          </div>
          {data.overviewBackgroundEnabled !== false && (
            <SiteIllustration key={data.overviewBackgroundUrl} url={data.overviewBackgroundUrl} />
          )}
        </div>
        <div className="metrics overview-metrics">
          <section className="metrics-item">
            <Link className="metrics-item-link" to="/admin/folders">
              <Images />
              <span>图片总数</span>
              <strong>{data.images.total ?? 0}</strong>
            </Link>
          </section>
          <section className="metrics-item">
            <Link className="metrics-item-link" to="/admin/settings?tab=storage">
              <HardDrive />
              <span>存储占用</span>
              <strong>{bytes(data.images.bytes)}</strong>
            </Link>
          </section>
          <section className="metrics-item">
            <Link className="metrics-item-link" to="/admin/folders">
              <FolderOpen />
              <span>文件夹</span>
              <strong>{folders.data?.items.length ?? data.folders}</strong>
            </Link>
          </section>
          <section>
            <Globe />
            <span>公开 / 私有</span>
            <strong>
              {data.images.publicCount ?? 0}
              <span className="metrics-pair"> / {data.images.privateCount ?? 0}</span>
            </strong>
          </section>
          <section className="metrics-item">
            <Link className="metrics-item-link" to="/admin/services">
              <Activity />
              <span>累计调用</span>
              <strong>{Number(data.services.calls ?? 0).toLocaleString()}</strong>
            </Link>
          </section>
        </div>
      </div>
      {failed > 0 && (
        <Link className="overview-alert" to="/admin/organize?tab=failed">
          <AlertTriangle size={15} />
          <span>{failed} 个任务失败</span>
          <span className="overview-alert-link">查看</span>
        </Link>
      )}
      <QueryFeedback query={{ error: refreshError, refreshing, reload }} />
      <div className="panel overview-recent">
        <div className="section-heading">
          <h2>最近上传</h2>
          <Link to="/admin/folders">
            全部图片 <ArrowUpRight size={15} />
          </Link>
        </div>
        {data.recent.length ? (
          <div className="recent-grid">
            {data.recent.slice(0, 6).map((image: ImageInfo, index: number) => (
              <div key={image.id}>
                <div className="overview-thumbnail">
                  <Thumbnail
                    image={image}
                    onClick={() => setViewer({ items: data.recent, initialIndex: index })}
                  />
                </div>
                <Link to={`/admin/folders?folder=${image.folderId}`} title="在文件夹中打开">
                  <strong>{image.name}</strong>
                  <span className="overview-caption">
                    {image.width} × {image.height}
                    {image.createdAt ? ` · ${relativeTime(image.createdAt)}` : ''}
                  </span>
                </Link>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty">
            <Images size={32} />
            <h3>为你的图库添加第一张图片</h3>
            <p>创建文件夹后上传图片</p>
            <Button asChild variant="secondary">
              <Link to="/admin/folders">打开资源文件夹</Link>
            </Button>
          </div>
        )}
      </div>
      <div className="dashboard-bottom">
        <section className="panel">
          <div className="section-heading">
            <h2 title="缩略图和彻底删除任务会自动执行，失败后可重试。">后台任务</h2>
            <button
              className="icon-button"
              onClick={() => {
                void reload();
                void folders.reload();
              }}
              disabled={refreshing}
              aria-label="刷新数据"
            >
              <RefreshCw size={16} className={refreshing ? 'spin' : ''} />
            </button>
          </div>
          {data.jobs.length === 0 ? (
            <p className="muted">暂无后台任务</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th style={{ width: 160 }}>图片</th>
                    <th>任务</th>
                    <th>状态</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {data.jobs.map((job: any) => (
                    <tr key={job.id}>
                      <td title={job.image_id}>
                        {job.width && job.height ? (
                          <span className="job-name" title={job.image_name}>
                            {job.image_name}
                            <small>
                              {job.width} × {job.height}
                              {job.image_deleted ? '（已删除）' : ''}
                            </small>
                          </span>
                        ) : (
                          <span className="muted">已清除</span>
                        )}
                      </td>
                      <td>
                        {{
                          purge: '彻底删除',
                          thumbnail: '生成缩略图',
                          process: '图片处理',
                          classify: 'AI 分类',
                          finalize: '上传校验',
                        }[job.kind as string] ?? job.kind}
                      </td>
                      <td>
                        {job.state === 'failed' ? (
                          '失败'
                        ) : job.state === 'running' ? (
                          <span className="badge">处理中</span>
                        ) : (
                          <span className="badge">等待中</span>
                        )}
                        {job.error && (
                          <small
                            title={job.error}
                            style={{
                              display: 'block',
                              maxWidth: 240,
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {job.error}
                          </small>
                        )}
                      </td>
                      <td>
                        {job.state === 'failed' && (
                          <Button
                            variant="secondary"
                            disabled={action.pending}
                            onClick={() =>
                              void action.run(async () => {
                                await api(`admin/jobs/${job.id}/retry`, json('POST'));
                                await reload();
                              }, '已安排重试')
                            }
                          >
                            重试
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section className="panel distribution">
          <div className="section-heading">
            <h2>文件夹分布</h2>
            <small>按图片数量</small>
          </div>
          <QueryFeedback query={folders} />
          <div className="distribution-bar">
            {rows.map(({ folder }, i) => (
              <i key={folder.id} style={{ flexGrow: folder.count, background: folderColor(i) }} />
            ))}
          </div>
          <div className="distribution-list">
            {rows.map(({ folder, path }, i) => (
              <Link key={folder.id} title={path} to={`/admin/folders?folder=${folder.id}`}>
                <i style={{ background: folderColor(i) }} />
                <span>{path}</span>
                <b>{folder.count}</b>
                <small>
                  {data.images.total ? Math.round((folder.count / data.images.total) * 100) : 0}%
                </small>
              </Link>
            ))}
          </div>
        </section>
      </div>
      {viewer && (
        <GalleryViewer
          {...viewer}
          folders={folders.data?.items}
          close={() => setViewer(undefined)}
        />
      )}
      <UploadModal
        open={upload}
        close={() => setUpload(false)}
        folders={folders.data?.items ?? []}
        current=""
        reload={async () => {
          await Promise.all([reload(), folders.reload()]);
        }}
      />
    </>
  );
}
const folderTabs = [
  ['图片', Images],
  ['API', Code2],
  ['权限', ShieldCheck],
  ['存储', HardDrive],
  ['设置', Settings2],
] as const;

export function Resources() {
  const confirm = useConfirm();
  const [searchParams, setSearchParams] = useSearchParams(),
    folderId = searchParams.get('folder') ?? '',
    { folders, createFolder } = useWorkspace(),
    storages = useData('admin/storage-backends'),
    [tab, setTab] = useState('图片'),
    [page, setPage] = useState(1),
    [search, setSearch] = useState(''),
    [filter, setFilter] = useState(''),
    [mediaType, setMediaType] = useState(''),
    [selected, setSelected] = useState<string[]>([]),
    [list, setList] = useState(false),
    [visibility, setVisibility] = useState(''),
    [sort, setSort] = useState(''),
    [uploadOpen, setUploadOpen] = useState(false),
    [preview, setPreview] = useState<ViewerSelection>(),
    [editor, setEditor] = useState<any>(),
    [moveTarget, setMoveTarget] = useState('');
  const folderMarker = useActiveMarker();
  const viewMarker = useActiveMarker();
  const [treeOpen, setTreeOpen] = useState(false);
  const [showAllFolders, setShowAllFolders] = useState(false);
  const [migrationOpen, setMigrationOpen] = useState(false),
    navigate = useNavigate();
  const action = useAction();
  useEffect(() => {
    const t = setTimeout(() => {
      if (search !== filter) {
        setFilter(search);
        setSelected([]);
        setPage(1);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [search]);
  useEffect(() => {
    setPage(1);
    setSelected([]);
    setTab('图片');
    setTreeOpen(false);
    setShowAllFolders(false);
  }, [folderId]);
  const imageParams = new URLSearchParams({ folderId, search: filter, page: String(page) });
  if (mediaType) imageParams.set('mediaType', mediaType);
  if (visibility) imageParams.set('visibility', visibility);
  if (sort) imageParams.set('sort', sort);
  const imageQuery = imageParams.toString();
  const hasFilters = !!(filter || mediaType || visibility);
  const images = useData(`admin/images?${imageQuery}`),
    folder = folders.data?.items.find((f: any) => f.id === folderId),
    allFolders = folders.data?.items ?? [];
  useEffect(() => {
    if (images.data && page > 1 && images.data.total <= 40 * (page - 1))
      setPage(Math.max(1, Math.ceil(images.data.total / 40)));
  }, [images.data, page]);
  const previousPage = useRef<{ key: string; ids: string[] } | undefined>(undefined);
  useEffect(() => {
    if (!images.data) return;
    const ids = images.data.items.map((image: any) => image.id as string);
    const previous = previousPage.current;
    if (previous?.key === imageQuery)
      setSelected((selected) =>
        selected.filter((id) => !previous.ids.includes(id) || ids.includes(id)),
      );
    previousPage.current = { key: imageQuery, ids };
  }, [images.data, imageQuery]);
  const changeFilter = (set: (v: string) => void, value: string) => {
    set(value);
    setSelected([]);
    setPage(1);
  };
  const reload = async () => {
    await Promise.all([folders.reload(), images.reload()]);
  };
  const batch = async (actionName: string, extra = {}, id?: string) => {
    await action.run(async () => {
      await api(
        'admin/images/batch',
        json('POST', { ids: id ? [id] : selected, action: actionName, ...extra }),
      );
      setSelected((current) => (id ? current.filter((item) => item !== id) : []));
      setPreview(undefined);
      await reload();
    });
  };
  async function remove(image: ImageInfo) {
    if (await confirm(`将“${image.name}”移入回收站？可在回收站恢复。`))
      void batch('delete', {}, image.id);
  }
  async function deleteFolder() {
    if (!folder || folder.system) return;
    if (await confirm(`删除空文件夹“${folder.name}”？含有子目录或回收站图片的文件夹无法删除。`))
      await action.run(async () => {
        await api(`admin/folders/${folder.id}`, json('DELETE'));
        setSearchParams({});
        await folders.reload();
      });
  }
  const folderList = folderRows(allFolders);
  const children = folderList
    .map(({ folder }, i) => ({ folder, color: folderColor(i) }))
    .filter(({ folder }) => (folder.parent_id ?? '') === folderId);
  const parent = allFolders.find((item) => item.id === folder?.parent_id);
  return (
    <div className="resources-page">
      <PageHeading title="资源文件夹">
        <div className="button-row">
          <Button variant="secondary" onClick={createFolder}>
            <FolderPlus size={17} />
            新建文件夹
          </Button>
          <Button onClick={() => setUploadOpen(true)}>
            <Upload size={17} />
            上传图片
          </Button>
        </div>
      </PageHeading>
      <div className="resource-layout">
        <section className="resource-content panel">
          {(folders.error || folders.refreshError) && <QueryFeedback query={folders} />}
          <div className="folder-heading">
            <div className="folder-title">
              <span className="folder-emblem">
                {folder ? <FolderOpen size={23} /> : <Images size={23} />}
              </span>
              <div>
                <div className="folder-name">
                  <h2 title={folder?.name}>{folder?.name ?? '所有图片'}</h2>
                  {folder && (
                    <span className="folder-access">
                      {folder.effective_visibility === 'public' ? (
                        <Globe size={13} />
                      ) : (
                        <LockKeyhole size={13} />
                      )}
                      {folder.effective_visibility === 'public' ? '公开' : '私有'}
                    </span>
                  )}
                </div>
                <small>
                  {folder
                    ? `${folder.count} 项资源 · ${bytes(folder.size)}`
                    : `${allFolders.length} 个文件夹`}
                </small>
              </div>
            </div>
            {parent && (
              <Link
                className="icon-button folder-up"
                to={`?folder=${parent.id}`}
                aria-label={`返回上级文件夹 ${parent.name}`}
                title={`返回 ${parent.name}`}
              >
                <ArrowUp size={17} />
              </Link>
            )}
            <Select
              aria-label="选择资源文件夹"
              value={folderId}
              onChange={(e) => setSearchParams(e.target.value ? { folder: e.target.value } : {})}
            >
              <option value="">所有图片</option>
              {folderList.map(({ folder, path }) => (
                <option key={folder.id} value={folder.id}>
                  {path}
                </option>
              ))}
            </Select>
            <button
              className="folder-tree-toggle secondary button"
              aria-expanded={treeOpen}
              aria-controls="resource-folder-tree"
              aria-label={treeOpen ? '收起文件夹' : '选择文件夹'}
              onClick={() => setTreeOpen(!treeOpen)}
            >
              目录{treeOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>
            {folder && !folder.system && tab !== '设置' && (
              <button
                className="icon-button image-remove"
                aria-label="删除文件夹"
                title="删除文件夹"
                disabled={action.pending}
                onClick={deleteFolder}
              >
                <Trash2 size={17} />
              </button>
            )}
          </div>
          <aside
            id="resource-folder-tree"
            className={'folder-tree ' + (treeOpen ? 'tree-open' : '')}
          >
            {treeOpen && (
              <FolderTree current={folderId} items={allFolders} close={() => setTreeOpen(false)} />
            )}
          </aside>
          {folder && (
            <div className="tabs folder-tabs" role="tablist" aria-label="文件夹管理">
              {folderTabs.map(([t, Icon]) => (
                <button
                  role="tab"
                  ref={tab === t ? folderMarker : undefined}
                  aria-selected={tab === t}
                  key={t}
                  className={tab === t ? 'active' : ''}
                  onClick={() => setTab(t)}
                >
                  <Icon size={16} aria-hidden="true" />
                  {t}
                </button>
              ))}
            </div>
          )}
          {tab === '图片' || !folder ? (
            <>
              {children.length > 0 && (
                <div className="folder-browser">
                  <div className="folder-browser-heading">
                    <h3>
                      {folder ? '子文件夹' : '顶级文件夹'} <small>{children.length}</small>
                    </h3>
                    {children.length > 4 && (
                      <button
                        className="text-link"
                        aria-expanded={showAllFolders}
                        onClick={() => setShowAllFolders(!showAllFolders)}
                      >
                        {showAllFolders ? '收起' : '展开全部'}
                        {showAllFolders ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                      </button>
                    )}
                  </div>
                  <div className="subfolders">
                    {(showAllFolders ? children : children.slice(0, 4)).map(
                      ({ folder: child, color }) => (
                        <Link key={child.id} to={`?folder=${child.id}`} title={child.name}>
                          <Folder size={20} color={color} fill={color + '25'} />
                          <strong>{child.name}</strong>
                          {child.effective_visibility === 'private' && (
                            <LockKeyhole aria-label="私有" size={13} />
                          )}
                          <small>{child.count}</small>
                        </Link>
                      ),
                    )}
                  </div>
                </div>
              )}
              <div className="toolbar">
                <div className="folder-search">
                  <Search size={16} aria-hidden="true" />
                  <input
                    aria-label="搜索当前图片"
                    placeholder="搜索图片名称或标签"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <Select
                  aria-label="筛选媒体类型"
                  value={mediaType}
                  onChange={(e) => changeFilter(setMediaType, e.target.value)}
                >
                  <option value="">图片和视频</option>
                  <option value="image">仅图片</option>
                  <option value="video">仅视频</option>
                </Select>
                <Select
                  aria-label="筛选权限"
                  value={visibility}
                  onChange={(e) => changeFilter(setVisibility, e.target.value)}
                >
                  <option value="">全部权限</option>
                  <option value="public">公开</option>
                  <option value="private">私有</option>
                </Select>
                <Select
                  aria-label="资源排序"
                  value={sort}
                  onChange={(e) => changeFilter(setSort, e.target.value)}
                >
                  <option value="">最新上传</option>
                  <option value="oldest">最早上传</option>
                  <option value="name">按名称</option>
                  <option value="size">最大文件</option>
                </Select>
                <div className="folder-view">
                  <div className="segmented">
                    <button
                      aria-label="网格视图"
                      ref={!list ? viewMarker : undefined}
                      aria-pressed={!list}
                      onClick={() => setList(false)}
                    >
                      <LayoutGrid size={17} />
                    </button>
                    <button
                      ref={list ? viewMarker : undefined}
                      aria-label="列表视图"
                      aria-pressed={list}
                      onClick={() => setList(true)}
                    >
                      <List size={17} />
                    </button>
                  </div>
                  <Button variant="ghost" onClick={() => void reload()} aria-label="刷新图片">
                    <RefreshCw size={16} />
                  </Button>
                </div>
              </div>
              <div className="selection-slot">
                <span className="resource-count muted">共 {images.data?.total ?? 0} 项</span>
                {selected.length > 0 ? (
                  <div className="selection-bar">
                    <span>已选 {selected.length} 项</span>
                    <button
                      className="text-link"
                      disabled={action.pending}
                      onClick={() =>
                        setSelected(
                          Array.from(
                            new Set([
                              ...selected,
                              ...(images.data?.items ?? []).map((image: any) => image.id),
                            ]),
                          ),
                        )
                      }
                    >
                      全选本页
                    </button>
                    <button
                      className="text-link"
                      disabled={action.pending}
                      onClick={() => setSelected([])}
                    >
                      清除
                    </button>
                    <Select
                      aria-label="批量移动目标"
                      value={moveTarget}
                      onChange={(e) => setMoveTarget(e.target.value)}
                    >
                      <option value="">目标文件夹</option>
                      <FolderOptions folders={allFolders} />
                    </Select>
                    <Button
                      variant="secondary"
                      disabled={!moveTarget || action.pending || selected.length > 100}
                      onClick={() => void batch('move', { folderId: moveTarget })}
                    >
                      移动
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={selected.length > 100 || action.pending}
                      onClick={() => setMigrationOpen(true)}
                    >
                      迁移存储
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={action.pending || selected.length > 100}
                      onClick={() => void batch('visibility', { visibility: 'public' })}
                    >
                      公开
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={action.pending || selected.length > 100}
                      onClick={() => void batch('visibility', { visibility: 'private' })}
                    >
                      私有
                    </Button>
                    <Button
                      variant="destructive"
                      disabled={action.pending || selected.length > 100}
                      onClick={async () => {
                        if (
                          await confirm(`将 ${selected.length} 张图片移入回收站？可在回收站恢复。`)
                        )
                          void batch('delete');
                      }}
                    >
                      移入回收站
                    </Button>
                  </div>
                ) : (
                  <div className="selection-empty">
                    <button
                      className="text-link"
                      disabled={!images.data?.items.length}
                      onClick={() =>
                        setSelected((images.data?.items ?? []).map((image: any) => image.id))
                      }
                    >
                      全选本页
                    </button>
                  </div>
                )}
                {selected.length > 100 && (
                  <p className="form-error" role="alert">
                    每次最多操作 100 张图片，请减少选中数量。
                  </p>
                )}
              </div>
              <QueryFeedback query={images} backgroundOnly />
              {images.loading ? (
                <Busy />
              ) : images.error ? (
                <QueryFeedback query={images} />
              ) : images.data?.items.length ? (
                <div className={'image-grid' + (list ? ' image-list' : '')}>
                  {images.data.items.map((image: ImageInfo, index: number) => (
                    <article
                      className={'image-card ' + (selected.includes(image.id) ? 'selected' : '')}
                      key={image.id}
                      onClickCapture={(e) => {
                        if (
                          (e.ctrlKey || e.metaKey) &&
                          (e.target as HTMLElement).closest('.image-thumb')
                        ) {
                          e.preventDefault();
                          e.stopPropagation();
                          setSelected((current) =>
                            current.includes(image.id)
                              ? current.filter((id) => id !== image.id)
                              : [...current, image.id],
                          );
                        }
                      }}
                    >
                      <div className="image-card-top">
                        <Thumbnail
                          image={{ ...image, width: 4, height: 3 }}
                          onClick={() =>
                            setPreview({ items: images.data.items, initialIndex: index })
                          }
                        />
                        <input
                          type="checkbox"
                          aria-label={`选择 ${image.name}`}
                          checked={selected.includes(image.id)}
                          onChange={(e) =>
                            setSelected(
                              e.target.checked
                                ? [...selected, image.id]
                                : selected.filter((x) => x !== image.id),
                            )
                          }
                        />
                      </div>
                      <div className="image-card-meta">
                        <strong title={image.name}>{image.name}</strong>
                        <div className="image-card-details">
                          <small>
                            {image.width} × {image.height} · {bytes(image.size)}
                          </small>
                          <div className="image-card-actions">
                            <span
                              className="visibility-dot"
                              title={image.effectiveVisibility === 'public' ? '公开' : '私有'}
                            >
                              {image.effectiveVisibility === 'public' ? (
                                <Globe size={13} />
                              ) : (
                                <LockKeyhole size={13} />
                              )}
                            </span>
                            <button
                              className="icon-button image-edit"
                              aria-label="编辑信息"
                              onClick={() => setEditor(image)}
                            >
                              <Pencil size={16} />
                            </button>
                            <button
                              className="icon-button image-remove"
                              aria-label={`删除图片 ${image.name}`}
                              title="删除图片"
                              disabled={action.pending}
                              onClick={() => void remove(image)}
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="empty">
                  <FolderOpen size={36} />
                  <h3>{hasFilters ? '没有符合条件的资源' : '留一点空间，给新的图片。'}</h3>
                  {hasFilters ? (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setSearch('');
                        setFilter('');
                        setVisibility('');
                        changeFilter(setMediaType, '');
                      }}
                    >
                      清除筛选
                    </Button>
                  ) : (
                    <>
                      <p>上传图片到这里，或从其他文件夹移动过来。</p>
                      <Button variant="secondary" onClick={() => setUploadOpen(true)}>
                        上传图片
                      </Button>
                    </>
                  )}
                </div>
              )}
              {images.data?.total > 40 && (
                <Pagination total={images.data?.total ?? 0} page={page} onChange={setPage} />
              )}
            </>
          ) : (
            <FolderPanel
              folder={folder}
              folders={allFolders}
              storages={storages.data?.items ?? []}
              tab={tab}
              reload={reload}
              deleteFolder={deleteFolder}
              deleting={action.pending}
            />
          )}
        </section>
      </div>
      <UploadModal
        open={uploadOpen}
        close={() => setUploadOpen(false)}
        folders={allFolders}
        current={folderId}
        reload={reload}
      />
      {preview && (
        <GalleryViewer
          {...preview}
          folders={allFolders}
          close={() => setPreview(undefined)}
          actions={(image) => (
            <div className="button-row">
              <Button
                onClick={() => {
                  setPreview(undefined);
                  setEditor(image);
                }}
              >
                编辑信息
              </Button>
              <Button
                variant="destructive"
                disabled={action.pending}
                onClick={() => void remove(image)}
              >
                移入回收站
              </Button>
            </div>
          )}
        />
      )}
      {migrationOpen && (
        <Suspense fallback={<Busy />}>
          <MigrationCreateDialog
            imageIds={selected}
            close={() => setMigrationOpen(false)}
            onStarted={(task) => {
              setSelected([]);
              navigate(`/admin/settings?tab=migrations&task=${task.id}`);
            }}
          />
        </Suspense>
      )}
      <ImageEditor
        image={editor}
        close={() => setEditor(undefined)}
        folders={allFolders}
        reload={reload}
      />
    </div>
  );
}
export function FolderCreate({ open, close, folders, parentId, reload }: any) {
  const formId = useId();
  const [title, setTitle] = useState(''),
    [parent, setParent] = useState(parentId),
    [custom, setCustom] = useState(false),
    [policy, setPolicy] = useState(processingDefaults),
    [vis, setVis] = useState('private'),
    action = useAction();
  useEffect(() => setParent(parentId), [parentId, open]);
  const destinations = folderRows(folders);
  const selected = destinations.find(({ folder }) => folder.id === parent);
  const restricted = selected?.folder.effective_visibility === 'private';
  const isPublic = vis === 'public' && !restricted;
  const visibilityHint =
    restricted && vis === 'public'
      ? '上级文件夹为私有，此文件夹仍为私有。'
      : isPublic
        ? '文件夹将在公开图库中显示，私有图片仍然隐藏。'
        : '此文件夹及其内容不会出现在公开图库中。';
  return (
    <Modal
      busy={action.pending}
      open={open}
      onOpenChange={(v) => {
        if (!v) close();
      }}
      title="新建文件夹"
      footer={
        <>
          <ActionFeedback action={action} />
          <div className="button-row">
            <Button type="button" variant="secondary" disabled={action.pending} onClick={close}>
              取消
            </Button>
            <Button type="submit" form={formId} disabled={action.pending || !title.trim()}>
              <FolderPlus size={17} aria-hidden="true" />
              {action.pending ? '正在创建…' : '创建文件夹'}
            </Button>
          </div>
        </>
      }
    >
      <form
        id={formId}
        className="folder-create"
        onSubmit={(e) => {
          e.preventDefault();
          void action.run(async () => {
            await api(
              'admin/folders',
              json('POST', {
                name: title,
                parentId: parent || null,
                visibility: vis,
                processingPolicy: custom ? policy : null,
              }),
            );
            await reload();
            setTitle('');
            close();
          });
        }}
      >
        <div className="form-grid">
          <Field label="文件夹名称">
            <input
              autoFocus
              placeholder="输入文件夹名称"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              maxLength={120}
            />
          </Field>
          <Field label="上级文件夹">
            <Select value={parent} onChange={(e) => setParent(e.target.value)}>
              <option value="">顶级文件夹</option>
              {destinations.map(({ folder, path }) => (
                <option key={folder.id} value={folder.id}>
                  {path}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="folder-create-path">
          <FolderOpen size={19} aria-hidden="true" />
          <span>
            {selected?.path ?? '根目录'} / <strong>{title.trim() || '新文件夹'}</strong>
          </span>
          <span role="status">
            {isPublic ? (
              <Globe size={14} aria-hidden="true" />
            ) : (
              <LockKeyhole size={14} aria-hidden="true" />
            )}
            {isPublic ? '实际公开' : '实际私有'}
          </span>
        </div>
        <Field label="自身权限" hint={visibilityHint}>
          <Select value={vis} onChange={(e) => setVis(e.target.value)}>
            <option value="private">私有</option>
            <option value="public">公开</option>
          </Select>
        </Field>
        <div className="folder-create-policy">
          <Check
            label="继承系统图片处理策略"
            checked={!custom}
            onChange={(e) => setCustom(!e.target.checked)}
          />
          <p className="muted">
            {custom ? '以下设置仅用于此文件夹。' : '关闭后可单独设置输出格式、压缩质量和图片尺寸。'}
          </p>
        </div>
        {custom && <ProcessingEditor value={policy} onChange={setPolicy} />}
      </form>
    </Modal>
  );
}
function FolderApiPanel({ folder }: { folder: any }) {
  const services = useData('admin/random-services');
  const notice = useNotice();
  const service = services.data?.items.find(
    (item: any) => item.kind === 'folder' && (item.folder_id ?? item.folderId) === folder.id,
  );
  const base = `/api/v1/folders/${folder.id}/`;
  const copyUrl = (path: string) =>
    void copy(absolute(path))
      .then(() => notice('已复制'))
      .catch(() => notice('复制失败', true));
  return (
    <div className="folder-api">
      <h3>文件夹接口</h3>
      <p className="muted">每个接口都指向此文件夹。访问私有资源需要授权。</p>
      <QueryFeedback query={services} />
      <div className="api-prefix">
        <code>{base}</code>
        <button
          type="button"
          className="icon-button api-copy"
          aria-label="复制 API 公共前缀"
          onClick={() => copyUrl(base)}
        >
          <span className="api-copy-label">复制</span>
          <Copy size={16} />
        </button>
      </div>
      {[
        ['专属上传', 'POST', 'upload'],
        ['图片列表', 'GET', 'images'],
        ['随机图片', 'GET', 'random'],
      ].map(([label, method, path]) => (
        <div className="api-row" key={path}>
          <strong>{label}</strong>
          <code>
            <b data-method={method}>{method}</b> {path}
          </code>
          {path === 'random' && !services.error && !services.loading && (
            <div className="api-service-state">
              {service && <span className="badge">{service.enabled ? '已启用' : '未启用'}</span>}
              <Link className="text-link" to={`/admin/services?folder=${folder.id}`}>
                {service?.enabled ? '管理服务' : '去配置'}
              </Link>
            </div>
          )}
          <button
            type="button"
            className="icon-button api-copy"
            aria-label={`复制${label}接口`}
            onClick={() => copyUrl(base + path)}
          >
            <span className="api-copy-label">复制</span>
            <Copy size={16} />
          </button>
        </div>
      ))}
      <p className="muted">上传接口使用具有此文件夹 upload 范围的 API Key。</p>
      <Link className="text-link" to="/docs">
        查看上传与鉴权示例 <ArrowUpRight size={15} />
      </Link>
    </div>
  );
}
function FolderPanel({ folder, folders, storages, tab, reload, deleteFolder, deleting }: any) {
  const [draft, setDraft] = useState<any>({}),
    action = useAction();
  useEffect(() => {
    setDraft({
      name: folder.name,
      description: folder.description,
      parentId: folder.parent_id,
      visibility: folder.visibility,
      storageId: folder.storage_id,
      sortOrder: folder.sort_order,
      coverId: folder.cover_id,
      processingPolicy: folder.processing_policy ? JSON.parse(folder.processing_policy) : null,
      aiEnabled: !!folder.ai_enabled,
    });
  }, [folder]);

  const destinations = folderRows(folders, folder.id);
  const parent = destinations.find(({ folder }) => folder.id === draft.parentId);
  const restricted = parent?.folder.effective_visibility === 'private';
  const isPublic = draft.visibility === 'public' && !restricted;
  const defaultStorage = storages.find((item: any) => item.is_default);
  const save = () =>
    action.run(async () => {
      const changes = { ...draft };
      if (folder.system) {
        delete changes.name;
        delete changes.parentId;
        delete changes.visibility;
      }
      await api(`admin/folders/${folder.id}`, json('PATCH', changes));
      await reload();
    });
  if (tab === 'API') return <FolderApiPanel folder={folder} />;
  return (
    <div className="folder-panel">
      <form
        className="panel-card"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="folder-panel-body">
          {tab === '权限' ? (
            <>
              <h3>访问权限</h3>
              <p className="muted">
                文件夹受所有上级目录的权限限制。公开文件夹中的私有图片仍需授权访问。
              </p>
              <div className="folder-create-path">
                <FolderOpen size={19} aria-hidden="true" />
                <span>
                  {parent?.path ?? '根目录'} / <strong>{draft.name}</strong>
                </span>
                <span role="status">
                  {isPublic ? <Globe size={14} /> : <LockKeyhole size={14} />}
                  {isPublic ? '保存后公开' : '保存后私有'}
                </span>
              </div>
              <div className="permission-field">
                <Field label="文件夹自身权限">
                  <Select
                    disabled={!!folder.system}
                    value={draft.visibility ?? 'private'}
                    onChange={(e) => setDraft({ ...draft, visibility: e.target.value })}
                  >
                    <option value="private">私有（仅授权访问）</option>
                    <option value="public">公开（任何人可访问）</option>
                  </Select>
                </Field>
              </div>
              <p>当前有效权限：{folder.effective_visibility === 'public' ? '公开' : '私有'}</p>

              {folder.system ? (
                <p className="muted">系统文件夹固定为私有。</p>
              ) : restricted && draft.visibility === 'public' ? (
                <p className="permission-warning">
                  <LockKeyhole size={15} />
                  上级文件夹为私有，保存后此文件夹仍为私有。
                </p>
              ) : (
                isPublic &&
                folder.effective_visibility !== 'public' && (
                  <p className="permission-warning">
                    <Globe size={15} />
                    保存后，访客可以浏览此目录下已设为公开的资源。
                  </p>
                )
              )}
            </>
          ) : tab === '存储' ? (
            <>
              <h3>默认上传存储</h3>
              <p className="muted">此设置只影响后续上传。已获授权的上传请求可以指定其他存储。</p>
              <Field
                label="文件夹默认存储"
                hint="已有资源会保留在原位置。要移动它们，请在图片页选中资源后使用「迁移存储」。"
              >
                <Select
                  value={draft.storageId ?? ''}
                  onChange={(e) => setDraft({ ...draft, storageId: e.target.value || null })}
                >
                  <option value="">
                    使用系统默认{defaultStorage ? '（' + defaultStorage.name + '）' : ''}
                  </option>
                  {storages
                    .filter((s: any) => s.enabled)
                    .map((s: any) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </Select>
              </Field>
            </>
          ) : (
            <>
              <h3>基本信息</h3>
              <div className="folder-settings-grid">
                <Field label="名称">
                  <input
                    disabled={!!folder.system}
                    value={draft.name ?? ''}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    required
                    maxLength={120}
                  />
                </Field>
                <Field label="上级文件夹">
                  <Select
                    disabled={!!folder.system}
                    value={draft.parentId ?? ''}
                    onChange={(e) => setDraft({ ...draft, parentId: e.target.value || null })}
                  >
                    <option value="">顶级文件夹</option>
                    {destinations.map(({ folder, path }) => (
                      <option key={folder.id} value={folder.id}>
                        {path}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="排序值">
                  <input
                    type="number"
                    value={draft.sortOrder ?? 0}
                    onChange={(e) => setDraft({ ...draft, sortOrder: Number(e.target.value) })}
                  />
                </Field>
                <Field label="封面图片 ID（可选）" hint="必须是当前文件夹内未删除图片的 ID。">
                  <input
                    placeholder="输入图片 ID"
                    value={draft.coverId ?? ''}
                    onChange={(e) => setDraft({ ...draft, coverId: e.target.value || null })}
                  />
                </Field>
              </div>
              <Field label="描述">
                <textarea
                  rows={2}
                  placeholder="可选，简要说明文件夹用途"
                  value={draft.description ?? ''}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  maxLength={1000}
                />
              </Field>
              <div className="folder-automation">
                <div className="folder-create-policy">
                  <Check
                    label="参与 AI 自动分类"
                    disabled={!!folder.system}
                    checked={!!draft.aiEnabled}
                    onChange={(e) => setDraft({ ...draft, aiEnabled: e.target.checked })}
                  />
                  <p className="muted">
                    {folder.system
                      ? '系统文件夹不能作为分类目标。'
                      : '开启后，AI 可以将符合条件的图片归入此目录。'}
                  </p>
                </div>
                <div className="folder-create-policy">
                  <Check
                    label="继承系统图片处理策略"
                    checked={draft.processingPolicy == null}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        processingPolicy: e.target.checked ? null : { ...processingDefaults },
                      })
                    }
                  />
                  <p className="muted">
                    {draft.processingPolicy
                      ? '以下设置仅用于此文件夹。'
                      : '关闭后可单独设置输出格式、压缩质量和图片尺寸。'}
                  </p>
                </div>
              </div>
              {draft.processingPolicy != null && (
                <ProcessingEditor
                  value={draft.processingPolicy}
                  onChange={(value) => setDraft({ ...draft, processingPolicy: value })}
                />
              )}
            </>
          )}
        </div>
        <footer className="panel-actions">
          <ActionFeedback action={action} />
          <Button className="panel-save" disabled={action.pending}>
            {action.pending ? '正在保存…' : '保存设置'}
          </Button>
        </footer>
      </form>
      {tab === '设置' && !folder.system && (
        <div className="danger-zone">
          <div>
            <h3>删除文件夹</h3>
            <p>仅可删除空文件夹。请先移走子文件夹，处理回收站中的资源和未完成的上传。</p>
          </div>
          <Button
            variant="destructive"
            disabled={action.pending || deleting}
            onClick={deleteFolder}
          >
            <Trash2 size={16} aria-hidden="true" />
            删除文件夹
          </Button>
        </div>
      )}
    </div>
  );
}
const imageDraft = (image: any) => ({
  name: image.name ?? '',
  folderId: image.folderId ?? '',
  visibility: image.visibility ?? 'private',
  tags: image.tags ?? [],
  description: image.description ?? '',
});
const imageStatus: Record<string, string> = {
  pending: '处理中',
  processing: '处理中',
  completed: '已完成',
  failed: '失败',
  skipped: '未启用',
};
function ImageEditor({ image, close, folders, reload }: any) {
  const confirm = useConfirm();
  const closing = useRef(false);
  const tagId = useId();
  const thumbnail = useImageSource(image ?? {}, true);
  const [processing, setProcessing] = useState<any>({ ...processingDefaults, enabled: true });
  const [draft, setDraft] = useState<any>({});
  const [tagInput, setTagInput] = useState('');
  const [nameEdited, setNameEdited] = useState(false);
  const generatedName = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(
    image?.name ?? '',
  );
  const action = useAction();
  useEffect(() => {
    if (image) {
      setDraft(imageDraft(image));
      setTagInput('');
      setNameEdited(false);
      setProcessing({ ...processingDefaults, enabled: true });
    }
  }, [image]);
  const tagsWith = (value: string) =>
    Array.from(
      new Set([
        ...(draft.tags ?? []),
        ...value
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
      ]),
    );
  const addTags = () => {
    setDraft({ ...draft, tags: tagsWith(tagInput) });
    setTagInput('');
  };
  const dirty =
    !!image && (JSON.stringify(draft) !== JSON.stringify(imageDraft(image)) || !!tagInput.trim());
  const requestClose = async () => {
    if (action.pending || closing.current) return;
    closing.current = true;
    try {
      if (!dirty || (await confirm('修改尚未保存，确认放弃？'))) close();
    } finally {
      closing.current = false;
    }
  };
  return (
    <Modal
      busy={action.pending}
      open={!!image}
      onOpenChange={(open) => {
        if (!open) void requestClose();
      }}
      title="编辑图片信息"
    >
      {image && (
        <form
          className="image-editor"
          onSubmit={(e) => {
            e.preventDefault();
            void action.run(async () => {
              await api(
                `admin/images/${image.id}`,
                json('PATCH', { ...draft, tags: tagsWith(tagInput) }),
              );
              await reload();
              close();
            });
          }}
        >
          <div className="image-editor-fields">
            <div className="image-editor-preview">
              <div className="image-editor-thumbnail">
                {thumbnail.failed ? (
                  <Images size={24} />
                ) : (
                  <img src={thumbnail.source} alt="图片缩略图" onError={thumbnail.onError} />
                )}
              </div>
              <div className="image-editor-facts">
                <strong>{generatedName ? '图片预览' : image.name}</strong>
                <small>
                  {image.width} × {image.height} · {bytes(image.size)} ·{' '}
                  {image.format?.toUpperCase()}
                </small>
              </div>
              <div className="image-editor-status">
                {[
                  ['处理', image.processingStatus],
                  ['分类', image.classificationStatus],
                ].map(([label, status]) => (
                  <span
                    key={label}
                    className={
                      'status-pill ' +
                      (status === 'completed'
                        ? 'completed'
                        : status === 'failed'
                          ? 'failed'
                          : status === 'pending' || status === 'processing'
                            ? 'processing'
                            : '')
                    }
                  >
                    <i aria-hidden="true" />
                    {label} · {imageStatus[status] ?? status}
                  </span>
                ))}
              </div>
            </div>

            <h4 className="form-section">归属与权限</h4>
            <div className="form-grid">
              <Field label="所属文件夹">
                <Select
                  value={draft.folderId ?? ''}
                  onChange={(e) => setDraft({ ...draft, folderId: e.target.value })}
                >
                  <FolderOptions folders={folders} />
                </Select>
              </Field>
              <Field label="自身权限">
                <Select
                  value={draft.visibility ?? 'private'}
                  onChange={(e) => setDraft({ ...draft, visibility: e.target.value })}
                >
                  <option value="private">私有</option>
                  <option value="public">公开</option>
                </Select>
              </Field>
            </div>
            <h4 className="form-section">内容</h4>
            <Field label="名称">
              <input
                required={!generatedName || nameEdited}
                placeholder={generatedName ? '未命名' : undefined}
                title={image.name}
                value={generatedName && !nameEdited ? '' : (draft.name ?? '')}
                onChange={(e) => {
                  setNameEdited(true);
                  setDraft({ ...draft, name: e.target.value });
                }}
              />
            </Field>
            <div className="field">
              <label htmlFor={tagId}>标签</label>
              <div className="image-tag-input">
                {(draft.tags ?? []).map((tag: string) => (
                  <span className="image-tag" key={tag}>
                    {tag}
                    <button
                      type="button"
                      aria-label={`删除标签 ${tag}`}
                      onClick={() =>
                        setDraft({
                          ...draft,
                          tags: draft.tags.filter((value: string) => value !== tag),
                        })
                      }
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
                <input
                  id={tagId}
                  value={tagInput}
                  placeholder="输入标签，按回车或逗号添加"
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (!e.nativeEvent.isComposing && (e.key === 'Enter' || e.key === ',')) {
                      e.preventDefault();
                      addTags();
                    }
                  }}
                />
              </div>
            </div>
            <Field label="描述">
              <textarea
                value={draft.description ?? ''}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              />
            </Field>
            {image.publicationHold && (
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  void action.run(async () => {
                    await api(`admin/images/${image.id}/use-original`, json('POST'));
                    await reload();
                    close();
                  }, '已使用原文件，按当前权限发布')
                }
              >
                {image.state === 'processing' ? '使用原图并结束处理' : '使用当前版本并结束整理'}
              </Button>
            )}

            {image.state === 'missing' && (
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  void action.run(async () => {
                    await api(`admin/images/${image.id}/check`, json('POST'));
                    await reload();
                  }, '文件已恢复可用')
                }
              >
                检查并恢复文件
              </Button>
            )}

            <ActionFeedback action={action} />
          </div>
          <footer className="image-editor-footer">
            <div className="image-editor-tools">
              <details className="image-technical">
                <summary>技术信息</summary>
                <p className="muted">图片 ID：{image.id}</p>
              </details>
              <Button type="button" variant="ghost" asChild>
                <a href={`/api/v1/admin/images/${image.id}/original`}>下载原始文件</a>
              </Button>
              {image.format === 'mp4' ? (
                <p className="muted">视频原样保存，不能使用图片处理。</p>
              ) : image.format === 'gif' ? (
                <p className="muted">GIF 原样保存，不能重新处理。</p>
              ) : (
                <details className="image-reprocess">
                  <summary>重新处理图片</summary>
                  <div className="image-reprocess-panel">
                    <ProcessingEditor value={processing} onChange={setProcessing} />
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={action.pending || !processing.enabled}
                      onClick={() =>
                        void action.run(async () => {
                          await api(
                            `admin/images/${image.id}/reprocess`,
                            json('POST', { processing }),
                          );
                          await reload();
                        }, '已提交处理任务，当前可用版本保持可访问')
                      }
                    >
                      提交处理任务
                    </Button>
                  </div>
                </details>
              )}
            </div>
            <div className="image-editor-save">
              <Button
                type="button"
                variant="secondary"
                disabled={action.pending}
                onClick={() => void requestClose()}
              >
                取消
              </Button>
              <Button disabled={action.pending}>{action.pending ? '正在提交…' : '保存信息'}</Button>
            </div>
          </footer>
        </form>
      )}
    </Modal>
  );
}
function UploadModal({ open, close, folders, current, reload }: any) {
  return (
    <Modal
      open={open}
      onOpenChange={(value) => {
        if (!value) close();
      }}
      title="上传图片"
      description="添加文件后立即上传。若上传中断，可重新选择原文件续传。"
    >
      <UploadCenter folders={folders} current={current} onComplete={reload} />
    </Modal>
  );
}
export function Trash() {
  const confirm = useConfirm();
  const notice = useNotice();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(''),
    [folderId, setFolderId] = useState('');
  const filtered = !!(search || folderId);
  const filters = new URLSearchParams();
  if (search) filters.set('search', search);
  if (folderId) filters.set('folderId', folderId);
  const { data, error, loading, reload, refreshError, refreshing } = useData(
    `admin/images?trash=true&page=${page}${filtered ? '&' + filters.toString() : ''}`,
  );
  const { folders } = useWorkspace();
  const action = useAction();
  const [selected, setSelected] = useState<string[]>([]);
  const [preview, setPreview] = useState<ViewerSelection>();
  const [clearProgress, setClearProgress] = useState<{ done: number; total: number }>();
  const selectAll = useRef<HTMLInputElement>(null);
  const items: any[] = data?.items ?? [];
  const eligible = items.filter((image) => image.state !== 'purging');
  const selectedItems = items.filter((image) => selected.includes(image.id));
  const selectedSize = selectedItems.reduce((size, image) => size + image.size, 0);
  const allSelected = eligible.length > 0 && eligible.every((image) => selected.includes(image.id));
  const busy = action.pending || !!clearProgress;
  useEffect(() => {
    setSelected([]);
  }, [page, data]);
  useEffect(() => {
    if (selectAll.current) selectAll.current.indeterminate = selected.length > 0 && !allSelected;
  }, [selected.length, allSelected, data]);
  useEffect(() => {
    if (data && page > Math.max(1, Math.ceil(data.total / 40)))
      setPage(Math.max(1, Math.ceil(data.total / 40)));
  }, [data, page]);
  const refresh = async () => {
    setSelected([]);
    await Promise.all([reload(), folders.reload()]);
  };
  const relativeTime = (ts: number) => {
    const now = new Date(),
      date = new Date(ts);
    const minutes = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 60000));
    if (minutes < 1) return '刚刚';
    if (minutes < 60) return `${minutes} 分钟前`;
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const day = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const days = Math.round((today - day) / 86400000);
    if (days === 1) return '昨天';
    if (days > 1) return `${days} 天前`;
    return `${Math.floor(minutes / 60)} 小时前`;
  };
  const paths = new Map(
    folderRows(folders.data?.items ?? []).map(({ folder, path }) => [folder.id, path]),
  );
  const folderName = (image: any) => {
    if (!image.folderId || image.folderId === 'uncategorized') return '未分类';
    if (folders.loading) return '加载中…';
    if (folders.error) return '文件夹信息不可用';
    return paths.get(image.folderId) ?? '已删除的文件夹';
  };
  const trashImage = (image: any) => {
    const url = `/api/v1/admin/images/${image.id}/trash-preview`;
    return {
      ...image,
      name: image.name,
      url,
      logicalUrl: url,
      thumbnailUrl: url + '?thumbnail=true',
      logicalThumbnailUrl: url + '?thumbnail=true',
      thumbnailState: image.format === 'mp4' ? image.thumbnailState : 'ready',
      urlExpiresAt: undefined,
      thumbnailUrlExpiresAt: undefined,
    };
  };
  const batch = async (permanent: boolean) => {
    const count = selected.length;
    const message = permanent
      ? `彻底删除 ${count} 项资源（合计 ${bytes(selectedSize)}）后无法恢复，确认删除？`
      : `恢复 ${count} 项资源？恢复前请确认目标文件夹权限。`;
    if (!(await confirm(message))) return;
    void action.run(
      async () => {
        const receipt = await api(
          'admin/images/batch',
          json('POST', { ids: selected, action: permanent ? 'permanent' : 'restore' }),
        );
        await refresh();
        if (permanent)
          notice(
            `已安排彻底删除 ${count - (receipt.skipped ?? 0)} 项${receipt.skipped ? `，跳过 ${receipt.skipped} 项不在回收站或已不存在的资源` : ''}`,
          );
      },
      permanent ? '' : `已恢复 ${count} 项`,
    );
  };
  const emptyTrash = async () => {
    if (
      !data ||
      !(await confirm(
        `将彻底删除回收站内全部 ${data.total} 项资源（合计 ${bytes(data.totalSize)}），此操作无法撤销。`,
      ))
    )
      return;
    void action.run(async () => {
      let total = data.total,
        done = 0,
        previousTotal = total,
        lastProgress = Date.now();
      setClearProgress({ done, total });
      setSelected([]);
      try {
        for (;;) {
          let list = await api('admin/images?trash=true&page=1&limit=100');
          if (list.total < previousTotal) lastProgress = Date.now();
          total = Math.max(total, done + list.total);
          done = Math.max(done, total - list.total);
          previousTotal = list.total;
          setClearProgress({ done, total });
          if (list.total === 0) break;
          let ids = list.items
            .filter((image: any) => image.state !== 'purging')
            .map((image: any) => image.id);
          for (let nextPage = 2; !ids.length && (nextPage - 1) * 100 < list.total; nextPage++) {
            list = await api(`admin/images?trash=true&page=${nextPage}&limit=100`);
            ids = list.items
              .filter((image: any) => image.state !== 'purging')
              .map((image: any) => image.id);
          }
          if (ids.length) {
            const receipt = await api(
              'admin/images/batch',
              json('POST', { ids, action: 'permanent' }),
            );
            if ((receipt.skipped ?? 0) < ids.length) lastProgress = Date.now();
            await refresh();
          }
          if (Date.now() - lastProgress > 120000)
            throw new Error('删除任务已提交，但仍有图片未完成删除。请稍后刷新回收站。');
          if (!ids.length) {
            await refresh();
            await new Promise((resolve) => setTimeout(resolve, 1000));
          }
        }
      } finally {
        await refresh();
        setClearProgress(undefined);
      }
    }, '已清空回收站');
  };
  return (
    <div className="trash-page">
      <PageHeading
        title="回收站"
        description="移入后停止对外访问，资源会保留到手动清理。恢复前请确认原文件夹权限。"
      >
        {clearProgress ? (
          <span role="status" className="muted">
            正在清空 {clearProgress.done} / {clearProgress.total}
          </span>
        ) : (
          !filtered &&
          data?.total > 0 &&
          data.totalSize != null && (
            <Button
              variant="destructive"
              disabled={busy || !!selected.length || refreshing}
              onClick={() => void emptyTrash()}
            >
              <Trash2 size={16} />
              清空回收站
            </Button>
          )
        )}
      </PageHeading>
      <QueryFeedback query={{ error: refreshError, refreshing, reload: refresh }} />
      <ActionFeedback action={action} />
      <div className="panel trash-panel">
        <div className="trash-tools">
          <div className="trash-summary">
            <HardDrive size={20} aria-hidden="true" />
            <div>
              <strong>
                {data ? `${filtered ? '匹配' : '共'} ${data.total} 项资源` : '已删除资源'}
              </strong>
              {data?.totalSize != null && <small>回收站共占用 {bytes(data.totalSize)}</small>}
            </div>
          </div>
          <label className="folder-search">
            <Search size={16} />
            <input
              type="search"
              disabled={busy}
              aria-label="搜索回收站"
              placeholder="搜索资源名称或标签"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <Select
            disabled={busy}
            aria-label="按原文件夹筛选"
            value={folderId}
            onChange={(e) => {
              setFolderId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">所有文件夹</option>
            <FolderOptions folders={folders.data?.items ?? []} />
          </Select>
          <button
            className="icon-button"
            aria-label="刷新回收站"
            title="刷新回收站"
            disabled={busy || loading || refreshing}
            onClick={() => void refresh()}
          >
            <RefreshCw size={16} />
          </button>
        </div>
        {selected.length > 0 && (
          <div className="trash-selection">
            <strong>
              已选 {selected.length} 项 · {bytes(selectedSize)}
            </strong>
            <Button disabled={busy || selected.length > 100} onClick={() => void batch(false)}>
              <RotateCcw size={15} />
              恢复
            </Button>
            <Button
              variant="destructive"
              disabled={busy || selected.length > 100}
              onClick={() => void batch(true)}
            >
              <Trash2 size={15} />
              彻底删除
            </Button>
            <Button
              className="trash-cancel"
              variant="ghost"
              disabled={busy}
              onClick={() => setSelected([])}
            >
              取消选择
            </Button>
          </div>
        )}
        {loading ? (
          <Busy />
        ) : error ? (
          <QueryFeedback query={{ error, reload: refresh }} />
        ) : items.length ? (
          <table className="trash-table" aria-label="已删除资源">
            <thead>
              <tr>
                <th>
                  <label>
                    <input
                      ref={selectAll}
                      type="checkbox"
                      aria-label="全选本页回收站图片"
                      checked={allSelected}
                      disabled={busy || !eligible.length}
                      onChange={(e) =>
                        setSelected(e.target.checked ? eligible.map((image) => image.id) : [])
                      }
                    />
                    <span>全选本页</span>
                  </label>
                </th>
                <th>资源名称</th>
                <th>原文件夹</th>
                <th>大小</th>
                <th>删除时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {items.map((image) => {
                const path = folderName(image);
                const purging = image.state === 'purging';
                const checked = selected.includes(image.id);
                return (
                  <tr key={image.id} className={purging ? 'purging' : checked ? 'is-selected' : ''}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`选择 ${image.name}`}
                        disabled={busy || purging}
                        checked={checked}
                        onChange={(e) =>
                          setSelected((current) =>
                            e.target.checked
                              ? [...current, image.id]
                              : current.filter((id) => id !== image.id),
                          )
                        }
                      />
                    </td>
                    <td>
                      <div className="trash-image">
                        <div className="trash-thumbnail">
                          <Thumbnail
                            image={{ ...trashImage(image), width: 1, height: 1 }}
                            disabled={purging}
                            actionLabel={`预览 ${image.name}`}
                            onClick={() =>
                              setPreview({
                                items: eligible.map(trashImage),
                                initialIndex: eligible.indexOf(image),
                              })
                            }
                          />
                        </div>
                        <div className="trash-name">
                          <strong title={image.name}>{image.name}</strong>
                          <small>
                            {image.format?.toUpperCase()}
                            {image.width > 0 &&
                              image.height > 0 &&
                              ` · ${image.width} × ${image.height}`}
                          </small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="trash-folder" title={path}>
                        <Folder size={15} />
                        <span>{path}</span>
                      </div>
                    </td>
                    <td>{bytes(image.size)}</td>
                    <td title={new Date(image.deletedAt).toLocaleString('zh-CN')}>
                      {relativeTime(image.deletedAt)}
                      <span className="trash-time-label">删除</span>
                    </td>
                    <td>
                      <div className="trash-actions">
                        {purging ? (
                          <span className="badge">正在删除</span>
                        ) : (
                          <>
                            <Button
                              variant="ghost"
                              disabled={busy}
                              onClick={() =>
                                void action.run(async () => {
                                  await api(`admin/images/${image.id}/restore`, json('POST'));
                                  await refresh();
                                }, '已恢复')
                              }
                            >
                              <RotateCcw size={15} />
                              恢复
                            </Button>
                            <Button
                              variant="destructive"
                              disabled={busy}
                              onClick={async () => {
                                if (
                                  await confirm(
                                    `彻底删除资源“${image.name}”（${bytes(image.size)}）后无法恢复，确认删除？`,
                                  )
                                )
                                  void action.run(async () => {
                                    await api(`admin/images/${image.id}/permanent`, json('DELETE'));
                                    await refresh();
                                  }, '已安排彻底删除');
                              }}
                            >
                              <Trash2 size={15} />
                              彻底删除
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <div className="empty">
            <Trash2 size={36} />
            <h3>{filtered ? '没有符合条件的资源' : '回收站是空的。'}</h3>
            {filtered ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setSearch('');
                  setFolderId('');
                  setPage(1);
                }}
              >
                清除筛选
              </Button>
            ) : (
              <>
                <p>移入回收站的资源会显示在这里。</p>
                <Button asChild variant="secondary">
                  <Link to="/admin/folders">去资源文件夹</Link>
                </Button>
              </>
            )}
          </div>
        )}
      </div>
      {(data?.total ?? 0) > 40 && (
        <fieldset className="trash-pagination" disabled={busy}>
          <Pagination total={data.total} page={page} onChange={setPage} />
        </fieldset>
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
