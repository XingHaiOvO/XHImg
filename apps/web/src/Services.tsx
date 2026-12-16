import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FolderOpen,
  Link2,
  ListFilter,
  SlidersHorizontal,
  Plus,
  Shuffle,
  Copy,
  Play,
  Settings2,
  Globe,
  LockKeyhole,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { api, json, useData, useAction, useNotice, copy, absolute } from './api';
import {
  Select,
  QueryFeedback,
  useConfirm,
  ActionFeedback,
  Button,
  Field,
  Check,
  Modal,
  Busy,
} from './components/ui';
import { PageHeading } from './Resources';
import { Thumbnail } from './Public';
import { useActiveMarker } from './motion';
import { GalleryViewer } from './GalleryViewer';
import { useWorkspace, folderRows } from './AdminFolders';

import type { ImageInfo } from '../../../packages/shared/src/index';
const empty = {
  kind: 'custom',
  folderId: null,
  name: '',
  slug: '',
  description: '',
  visibility: 'private',
  enabled: false,
  mode: 'image',
  mediaType: 'image',
  includeChildren: false,
  rateLimit: 60,
  rules: [],
};
function ServiceCover({
  id,
  visibility,
  view,
}: {
  id: string;
  visibility: string;
  view: (image: ImageInfo) => void;
}) {
  const [exclude, setExclude] = useState('');
  const cover = useData<{ total: number; image: ImageInfo | null }>(
    `admin/random-services/${id}/cover?exclude=${encodeURIComponent(exclude)}`,
  );
  const image = cover.data?.image;
  return (
    <div className="service-cover">
      {image ? (
        <Thumbnail image={image} onClick={() => view(image)} />
      ) : (
        <span>
          <Shuffle size={24} />
          {cover.loading ? '加载中…' : cover.error ? '加载失败' : '暂无匹配资源'}
        </span>
      )}
      <span className="cover-badge">
        {visibility === 'public' ? (
          <>
            <Globe size={14} />
            公开
          </>
        ) : (
          <>
            <LockKeyhole size={14} />
            私有
          </>
        )}
      </span>
      <button
        className="cover-refresh"
        aria-label="切换封面"
        disabled={cover.loading}
        onClick={() => (image && image.id !== exclude ? setExclude(image.id) : void cover.reload())}
      >
        <RefreshCw size={15} />
      </button>
      {cover.data && <small>{cover.data.total} 项匹配</small>}
    </div>
  );
}
export function Services() {
  const marker = useActiveMarker();
  const services = useData('admin/random-services'),
    { folders } = useWorkspace(),
    [status, setStatus] = useState('全部'),
    [search, setSearch] = useState(''),
    [searchParams] = useSearchParams(),
    [editing, setEditing] = useState<any>(),
    [preview, setPreview] = useState<ImageInfo>(),
    action = useAction(),
    notice = useNotice();
  const [attempted, setAttempted] = useState(false);
  useEffect(() => {
    if (searchParams.get('folder') && services.data && !attempted) {
      const existing = services.data.items.find(
        (s: any) => s.folder_id === searchParams.get('folder'),
      );
      setEditing(existing ?? { ...empty, kind: 'folder', folderId: searchParams.get('folder') });
      setAttempted(true);
    }
  }, [services.data, searchParams, attempted]);
  const items = services.data?.items ?? [];
  const folderNames = new Map(
    folderRows(folders.data?.items ?? []).map(({ folder, path }) => [folder.id, path]),
  );
  const matches = (s: any, filter: string) =>
    filter === '全部' || (filter === '已启用') === !!s.enabled;
  const visible = items.filter(
    (s: any) =>
      matches(s, status) &&
      (s.name + ' ' + s.url).toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <>
      <PageHeading title="随机图服务">
        <Button onClick={() => setEditing({ ...empty })}>
          <Plus size={17} />
          创建服务
        </Button>
      </PageHeading>
      <div className="service-filters">
        <div className="segmented">
          {['全部', '已启用', '已停用'].map((label) => (
            <button
              key={label}
              ref={label === status ? marker : undefined}
              aria-pressed={label === status}
              onClick={() => setStatus(label)}
            >
              {label}
              <small>{items.filter((s: any) => matches(s, label)).length}</small>
            </button>
          ))}
        </div>
        <input
          type="search"
          aria-label="搜索服务名称或路径"
          placeholder="搜索服务名称或路径"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <QueryFeedback query={services} backgroundOnly />
      {services.loading ? (
        <Busy />
      ) : services.error ? (
        <QueryFeedback query={services} />
      ) : !services.data?.items.length ? (
        <section className="panel empty">
          <h2>还没有随机图服务</h2>
          <Button onClick={() => setEditing({ ...empty })}>
            <Plus size={17} />
            创建第一个服务
          </Button>
        </section>
      ) : (
        <div className="admin-services">
          {!visible.length && <p className="muted">没有符合条件的服务</p>}
          {visible.map((s: any) => (
            <article className="panel admin-service" key={s.id}>
              <ServiceCover
                key={JSON.stringify([
                  s.folder_id,
                  s.visibility,
                  s.mediaType,
                  s.include_children,
                  s.rules,
                ])}
                id={s.id}
                visibility={s.visibility}
                view={setPreview}
              />
              <div className="service-top">
                <div className="service-summary">
                  <div className="service-kind">
                    {s.kind === 'global'
                      ? '全站服务'
                      : s.kind === 'folder'
                        ? '文件夹服务'
                        : '自定义服务'}
                    {folderNames.has(s.folder_id) && <span> · {folderNames.get(s.folder_id)}</span>}
                  </div>
                  <h2 title={s.name}>{s.name}</h2>
                  {s.description && <p className="muted">{s.description}</p>}
                </div>
                <button
                  className="service-toggle"
                  aria-label={s.enabled ? '停用' : '启用'}
                  role="switch"
                  aria-checked={!!s.enabled}
                  disabled={action.pending}
                  onClick={() =>
                    void action.run(
                      async () => {
                        await api(
                          `admin/random-services/${s.id}`,
                          json('PUT', normalize({ ...s, enabled: !s.enabled })),
                        );
                        await services.reload();
                      },
                      s.enabled ? '已停用' : '已启用',
                    )
                  }
                >
                  {s.enabled ? '已启用' : '已停用'}
                  <i />
                </button>
              </div>
              <div className="endpoint">
                <b>GET</b>
                <code>{s.url}</code>
                <button
                  className="icon-button"
                  aria-label={`复制 ${s.name} 接口`}
                  onClick={() =>
                    void copy(absolute(s.url))
                      .then(() => notice('已复制'))
                      .catch(() => notice('复制失败', true))
                  }
                >
                  <Copy size={16} />
                </button>
              </div>
              <div className="service-controls">
                <div className="service-stats">
                  <span>
                    <strong>{s.calls}</strong>次调用
                  </span>
                  <span>
                    <strong title="成功率">
                      {s.calls ? ((s.successes / s.calls) * 100).toFixed(2) + '%' : '—'}
                    </strong>
                    成功 {s.successes} 次
                  </span>
                  <span className={s.failures > 0 ? 'service-failures' : 'service-no-failures'}>
                    <strong>{s.failures}</strong>次失败
                  </span>
                </div>
                <div className="button-row">
                  <Button variant="secondary" aria-label="配置" onClick={() => setEditing(s)}>
                    <Settings2 size={16} />
                    编辑配置
                  </Button>
                  <Button
                    variant="ghost"
                    aria-label="预览"
                    title="调用真实接口并预览结果"
                    disabled={!s.enabled || action.pending}
                    onClick={() =>
                      void action.run(async () => {
                        try {
                          const img = await api(s.url + '?mode=json');
                          setPreview({ ...img, name: s.name });
                        } finally {
                          await services.reload();
                        }
                      }, '')
                    }
                  >
                    <Play size={15} />
                    预览调用
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
      <ServiceEditor
        value={editing}
        close={() => setEditing(undefined)}
        folders={folders.data?.items ?? []}
        reload={services.reload}
      />
      {preview && (
        <GalleryViewer
          items={[preview]}
          initialIndex={0}
          folders={folders.data?.items}
          close={() => setPreview(undefined)}
        />
      )}
    </>
  );
}
function normalize(s: any) {
  return {
    kind: s.kind,
    folderId: s.folderId ?? s.folder_id ?? null,
    name: s.name,
    slug: s.slug ?? '',
    description: s.description ?? '',
    visibility: s.visibility,
    enabled: !!s.enabled,
    mode: s.mode,
    mediaType: s.mediaType ?? 'image',
    includeChildren: !!(s.includeChildren ?? s.include_children),
    rateLimit: s.rateLimit ?? s.rate_limit ?? 60,
    rules: (s.rules ?? []).map((r: any) => ({
      kind: r.kind,
      resourceId: r.resourceId ?? r.resource_id,
      descendants: !!r.descendants,
    })),
  };
}
function ServiceEditor({ value, close, folders, reload }: any) {
  const confirm = useConfirm();
  const closing = useRef(false);
  const [draft, setDraft] = useState<any>(empty),
    action = useAction();
  useEffect(() => {
    if (value) setDraft(normalize(value));
  }, [value]);
  const patch = (key: string, v: any) => setDraft({ ...draft, [key]: v });
  const dirty = !!value && JSON.stringify(draft) !== JSON.stringify(normalize(value));
  const destinations = folderRows(folders);
  const slug = draft.slug.trim().toLowerCase();
  const privateSource =
    draft.kind === 'folder' &&
    destinations.some(
      ({ folder }) => folder.id === draft.folderId && folder.effective_visibility === 'private',
    );
  const incompatibleAccess = privateSource && draft.visibility === 'public';
  return (
    <Modal
      busy={action.pending}
      open={!!value}
      onOpenChange={async (v) => {
        if (v || closing.current) return;
        closing.current = true;
        try {
          if (!dirty || (await confirm('修改尚未保存，确认放弃？'))) close();
        } finally {
          closing.current = false;
        }
      }}
      title={value?.id ? '配置随机图服务' : '创建随机图服务'}
    >
      <form
        className="service-editor"
        onSubmit={(e) => {
          e.preventDefault();
          void action.run(async () => {
            await api(
              'admin/random-services' + (value.id ? `/${value.id}` : ''),
              json(value.id ? 'PUT' : 'POST', draft),
            );
            await reload();
            close();
          });
        }}
      >
        <div className="service-editor-fields">
          <div className="form-grid">
            <Field label="服务名称">
              <input
                required
                placeholder="输入服务名称"
                value={draft.name}
                onChange={(e) => patch('name', e.target.value)}
                maxLength={120}
              />
            </Field>
            <Field label="接口 slug" hint="最多 64 位英文字母、数字或短横线，首尾不能是短横线。">
              <input
                value={draft.slug}
                onChange={(e) => patch('slug', e.target.value)}
                maxLength={64}
                placeholder="可选，留空使用默认地址"
                spellCheck={false}
              />
            </Field>
          </div>
          <div className="service-address">
            <Link2 size={16} aria-hidden="true" />
            <span>接口地址</span>
            <code>
              {slug
                ? `/api/v1/random/${slug}`
                : draft.kind === 'global'
                  ? '/api/v1/random'
                  : draft.kind === 'folder'
                    ? `/api/v1/folders/${draft.folderId ?? '{folderId}'}/random`
                    : `/api/v1/random/${value?.id ?? '{serviceId}'}`}
            </code>
          </div>
          {value?.slug && slug !== value.slug && (
            <p className="service-warning">
              保存后，原接口地址 /api/v1/random/{value.slug} 将失效。
            </p>
          )}
          <Field label="描述">
            <textarea
              rows={1}
              placeholder="可选，简要说明服务用途"
              value={draft.description}
              onChange={(e) => patch('description', e.target.value)}
              maxLength={1000}
            />
          </Field>
          <div className="service-section">
            <h3>
              <FolderOpen size={17} aria-hidden="true" />
              来源与权限
            </h3>
            {!incompatibleAccess && (
              <small>
                {draft.visibility === 'private'
                  ? '私有服务需授权调用，接口地址不能替代 API Key。'
                  : '公开服务只返回公开资源。'}
              </small>
            )}
          </div>
          <div className="form-grid">
            <Field label="服务类型">
              <Select
                disabled={!!value?.id}
                value={draft.kind}
                onChange={(e) => {
                  setDraft({ ...draft, kind: e.target.value, folderId: null });
                }}
              >
                {value?.kind === 'global' && <option value="global">全站</option>}
                <option value="custom">自定义来源</option>
                <option value="folder">文件夹</option>
              </Select>
            </Field>
            <Field label="访问策略">
              <Select
                value={draft.visibility}
                onChange={(e) => patch('visibility', e.target.value)}
              >
                <option value="private">私有（授权调用）</option>
                <option value="public">公开（仅公开资源）</option>
              </Select>
            </Field>
          </div>
          {draft.kind === 'folder' && (
            <div className="service-folder">
              <Field label="来源文件夹">
                <Select
                  required
                  value={draft.folderId ?? ''}
                  onChange={(e) => patch('folderId', e.target.value)}
                >
                  <option value="">选择文件夹</option>
                  {destinations.map(({ folder, path }) => (
                    <option key={folder.id} value={folder.id}>
                      {path}（{folder.effective_visibility === 'public' ? '公开' : '私有'}）
                    </option>
                  ))}
                </Select>
              </Field>
              <Check
                label="包含子文件夹"
                checked={draft.includeChildren}
                onChange={(e) => patch('includeChildren', e.target.checked)}
              />
            </div>
          )}
          <div className="service-section">
            <h3>
              <SlidersHorizontal size={17} aria-hidden="true" />
              响应与限流
            </h3>
            <small>上限为 0 时不限次数，API Key 自身的限额仍生效。</small>
          </div>
          <div className="form-grid service-response">
            <Field label="媒体类型">
              <Select
                value={draft.mediaType}
                onChange={(e) => {
                  const mediaType = e.target.value;
                  setDraft({
                    ...draft,
                    mediaType,
                    mode: mediaType !== 'image' && draft.mode === 'image' ? 'redirect' : draft.mode,
                  });
                }}
              >
                <option value="image">仅图片</option>
                <option value="video">仅视频</option>
                <option value="mixed">图片与视频混合</option>
              </Select>
            </Field>
            <Field
              label="默认响应"
              hint={
                draft.mediaType === 'mixed'
                  ? '默认随机返回图片或视频，指定 mode=image 时只返回图片。'
                  : undefined
              }
            >
              <Select value={draft.mode} onChange={(e) => patch('mode', e.target.value)}>
                {draft.mediaType === 'image' && <option value="image">图片二进制</option>}
                <option value="redirect">302 跳转</option>
                <option value="json">JSON</option>
              </Select>
            </Field>
            <Field label="每分钟调用上限（每调用者）">
              <input
                type="number"
                min="0"
                max="10000"
                value={draft.rateLimit}
                onChange={(e) => patch('rateLimit', Number(e.target.value))}
              />
            </Field>
          </div>
          <div className="service-section service-rules">
            <h3>
              <ListFilter size={17} aria-hidden="true" />
              筛选规则{draft.rules.length > 0 && <small>（{draft.rules.length}）</small>}
            </h3>
            <small>
              {draft.rules.length
                ? '合并所选来源，再应用排除条件和标签筛选。'
                : '默认从服务范围内的全部可用资源中随机选取。'}
            </small>
            <Button
              type="button"
              variant="ghost"
              onClick={(event) => {
                const form = event.currentTarget.form;
                patch('rules', [
                  ...draft.rules,
                  { kind: 'source_folder', resourceId: '', descendants: false },
                ]);
                requestAnimationFrame(() => {
                  const row = form?.querySelector('.rule-row:last-child');
                  row?.scrollIntoView({ block: 'nearest' });
                  row?.querySelector('select')?.focus({ preventScroll: true });
                });
              }}
            >
              <Plus size={15} />
              添加规则
            </Button>
          </div>
          {draft.rules.map((r: any, i: number) => (
            <div className="rule-row" key={i}>
              <Select
                aria-label={`规则 ${i + 1} 类型`}
                value={r.kind}
                onChange={(e) =>
                  patch(
                    'rules',
                    draft.rules.map((v: any, j: number) =>
                      j === i ? { ...v, kind: e.target.value, resourceId: '' } : v,
                    ),
                  )
                }
              >
                <option value="source_folder">包含文件夹</option>
                <option value="exclude_folder">排除文件夹</option>
                <option value="exclude_image">排除图片</option>
                <option value="tag">包含标签</option>
              </Select>
              {r.kind.endsWith('folder') ? (
                <Select
                  aria-label={`规则 ${i + 1} 文件夹`}
                  required
                  value={r.resourceId}
                  onChange={(e) =>
                    patch(
                      'rules',
                      draft.rules.map((v: any, j: number) =>
                        j === i ? { ...v, resourceId: e.target.value } : v,
                      ),
                    )
                  }
                >
                  <option value="">选择文件夹</option>
                  {destinations.map(({ folder, path }) => (
                    <option key={folder.id} value={folder.id}>
                      {path}
                    </option>
                  ))}
                </Select>
              ) : (
                <input
                  aria-label={r.kind === 'tag' ? '标签' : '排除的图片 ID'}
                  required
                  placeholder={r.kind === 'tag' ? '标签名称' : '图片 ID（在图片编辑中复制）'}
                  value={r.resourceId}
                  onChange={(e) =>
                    patch(
                      'rules',
                      draft.rules.map((v: any, j: number) =>
                        j === i ? { ...v, resourceId: e.target.value } : v,
                      ),
                    )
                  }
                />
              )}
              {r.kind.endsWith('folder') && (
                <Check
                  label="含子目录"
                  checked={r.descendants}
                  onChange={(e) =>
                    patch(
                      'rules',
                      draft.rules.map((v: any, j: number) =>
                        j === i ? { ...v, descendants: e.target.checked } : v,
                      ),
                    )
                  }
                />
              )}
              <button
                type="button"
                className="icon-button"
                aria-label={`删除规则 ${i + 1}`}
                onClick={() =>
                  patch(
                    'rules',
                    draft.rules.filter((_: any, j: number) => j !== i),
                  )
                }
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>
        <footer className="service-editor-footer">
          {incompatibleAccess ? (
            <p className="service-warning" role="alert">
              私有文件夹无法用于公开服务，请更换文件夹或改为私有访问。
            </p>
          ) : (
            <ActionFeedback action={action} />
          )}
          <Check
            label="启用此服务"
            checked={draft.enabled}
            onChange={(e) => patch('enabled', e.target.checked)}
          />
          {value?.id && value.kind !== 'global' && (
            <Button
              type="button"
              variant="destructive"
              disabled={action.pending}
              onClick={async () => {
                if (await confirm(`删除服务“${value.name}”后原接口地址将失效，确认删除？`))
                  void action.run(async () => {
                    await api(`admin/random-services/${value.id}`, json('DELETE'));
                    await reload();
                    close();
                  });
              }}
            >
              删除服务
            </Button>
          )}
          <Button className="service-save" disabled={action.pending || incompatibleAccess}>
            {action.pending ? '正在提交…' : '保存服务'}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}
