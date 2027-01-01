import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Shuffle,
  Copy,
  ArrowDown,
  ArrowUpRight,
  Images,
  RefreshCw,
  Code2,
  BookOpen,
  Upload,
  KeyRound,
  CircleAlert,
  FileJson,
  Info,
  Check,
  Maximize2,
  ImageOff,
  FolderOpen,
  GalleryHorizontal,
  Grid3X3,
  ListFilter,
  ArrowDownWideNarrow,
  RotateCcw,
  SearchX,
  Pause,
  Play,
} from 'lucide-react';
import { api, useData, useNotice, copy, absolute } from './api';
import { SearchInput, Select, Button, Busy } from './components/ui';
import type { ImageInfo } from '../../../packages/shared/src/index';
import { GalleryViewer } from './GalleryViewer';
import { useThumbnailSource } from './image-links';
import { useSiteSettings } from './site-settings';
import { animateEntrance, useActiveMarker } from './motion';

type PublicService = {
  id: string;
  name: string;
  description: string;
  url: string;
  mediaType: 'image' | 'video' | 'mixed';
};

function CopyButton({
  value,
  label,
  children,
  success,
  className,
}: {
  value: string;
  label: string;
  children?: React.ReactNode;
  success: string;
  className: string;
}) {
  const notice = useNotice();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button
      className={className}
      aria-label={label}
      title={children ? value : label}
      onClick={async () => {
        try {
          await copy(value);
          setCopied(true);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setCopied(false), 1500);
          notice(success);
        } catch {
          notice('复制失败，请手动复制', true);
        }
      }}
    >
      {children}
      <span>{copied ? <Check size={16} /> : <Copy size={16} />}</span>
    </button>
  );
}

export function Thumbnail({
  image,
  onClick,
  actionLabel,
  disabled,
  previewHint = false,
}: {
  image: Partial<ImageInfo>;
  onClick?: () => void;
  actionLabel?: string;
  disabled?: boolean;
  previewHint?: boolean;
}) {
  const thumbnail = useThumbnailSource(image);
  const video = image.format === 'mp4';
  return (
    <button
      className={previewHint ? 'image-thumb tile' : 'image-thumb'}
      aria-label={actionLabel ?? `查看 ${image.name ?? '图片'}`}
      aria-disabled={disabled || undefined}
      onClick={() => {
        if (disabled) return;
        if (!video && thumbnail.canRetry) thumbnail.retry();
        else onClick?.();
      }}
      style={
        !previewHint && image.width && image.height
          ? { aspectRatio: `${image.width}/${image.height}` }
          : previewHint
            ? undefined
            : { aspectRatio: '4/3' }
      }
    >
      {thumbnail.unavailable ? (
        <span className="thumb-placeholder">
          {video ? <Play size={24} /> : <ImageOff size={24} />}
          <small>
            {video ? '播放视频' : thumbnail.canRetry ? '加载失败，点击重试' : '预览暂未就绪'}
          </small>
        </span>
      ) : (
        <img
          src={thumbnail.source}
          alt={image.name ?? '随机图片预览'}
          loading="lazy"
          onError={thumbnail.onError}
          onLoad={thumbnail.onLoad}
        />
      )}
      {video && (
        <span className="thumbnail-video-badge" aria-hidden="true">
          <Play size={11} fill="currentColor" strokeWidth={0} /> 视频
        </span>
      )}
      {previewHint && image.format === 'gif' && (
        <span className="thumbnail-video-badge" aria-hidden="true">
          GIF
        </span>
      )}
      {previewHint && !thumbnail.unavailable && (
        <span className="thumbnail-preview-hint" aria-hidden="true">
          <span className="gallery-caption">
            <strong>{image.name}</strong>
            <small>
              {image.format?.toUpperCase()}
              {image.width && image.height ? ` · ${image.width} × ${image.height}` : ''}
            </small>
          </span>
          <span className="gallery-open">
            <span>{video ? '播放视频' : '查看大图'}</span>
            <Maximize2 size={16} />
          </span>
        </span>
      )}
    </button>
  );
}
type ServiceMedia = Partial<ImageInfo> & Pick<ImageInfo, 'url'>;
type ServiceFrame = { image: ServiceMedia; revision: number };

function ServiceVideo({
  source,
  poster,
  active,
  onReady,
  onError,
}: {
  source: string;
  poster?: string;
  active: boolean;
  onReady: () => void;
  onError: () => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const intent = useRef<'play' | 'pause'>(undefined);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const video = ref.current;
    if (!video || !active) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false;
    const syncPlayback = () => {
      const wantsPlayback = intent.current ? intent.current === 'play' : !motion.matches;
      if (visible && video.isConnected && wantsPlayback) {
        void video.play().catch(() => {});
      } else {
        video.pause();
      }
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncPlayback();
    });
    observer.observe(video);
    motion.addEventListener('change', syncPlayback);
    return () => {
      observer.disconnect();
      motion.removeEventListener('change', syncPlayback);
      video.pause();
    };
  }, [active]);

  return (
    <>
      <video
        ref={ref}
        src={source}
        poster={poster}
        muted
        playsInline
        loop
        preload="auto"
        onLoadedData={onReady}
        onError={onError}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      {active && (
        <button
          type="button"
          className="refresh-button service-play-button"
          aria-label={playing ? '暂停视频' : '播放视频'}
          onClick={() => {
            const video = ref.current!;
            if (video.paused) {
              intent.current = 'play';
              void video.play().catch(() => {});
            } else {
              intent.current = 'pause';
              video.pause();
            }
          }}
        >
          {playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
      )}
    </>
  );
}

function ServiceImage({
  frame,
  incoming,
  onReady,
  onFailure,
}: {
  frame: ServiceFrame;
  incoming: boolean;
  onReady: (frame: ServiceFrame) => void;
  onFailure: (frame: ServiceFrame) => void;
}) {
  const video = frame.image.format === 'mp4';
  const thumbnail = useThumbnailSource(frame.image, !video);
  const layer = useRef<HTMLSpanElement>(null);
  const [loaded, setLoaded] = useState('');
  const [videoReady, setVideoReady] = useState(false);
  const ready = video ? videoReady : loaded === thumbnail.source && !thumbnail.unavailable;
  useEffect(() => {
    if (!video && incoming && thumbnail.failed) onFailure(frame);
  }, [video, incoming, thumbnail.failed, frame, onFailure]);
  useLayoutEffect(() => {
    if (!incoming || !ready || !layer.current) return;
    const animation = animateEntrance(
      layer.current,
      [
        { opacity: 0, scale: 1.055 },
        { opacity: 1, scale: 1 },
      ],
      320,
    );
    if (!animation) {
      onReady(frame);
      return;
    }
    void animation.finished.then(
      () => onReady(frame),
      () => {},
    );
    return () => animation.cancel();
  }, [frame, incoming, onReady, ready]);
  return (
    <span
      ref={layer}
      className="service-image-layer"
      data-frame={incoming ? 'incoming' : 'current'}
      data-ready={ready}
      aria-hidden={incoming || undefined}
    >
      {video ? (
        <ServiceVideo
          source={frame.image.url}
          poster={thumbnail.unavailable ? undefined : thumbnail.source}
          active={!incoming}
          onReady={() => setVideoReady(true)}
          onError={() => onFailure(frame)}
        />
      ) : (
        (!thumbnail.unavailable || !incoming) && (
          <img
            src={incoming ? thumbnail.source : loaded}
            alt={frame.image.name ?? '随机图片预览'}
            loading="lazy"
            onLoad={() => {
              thumbnail.onLoad();
              if (incoming) setLoaded(thumbnail.source);
            }}
            onError={thumbnail.onError}
          />
        )
      )}
      {video && (
        <span className="thumbnail-video-badge">
          <Play size={12} /> 视频
        </span>
      )}
    </span>
  );
}

function ServiceCard({ service, round }: { service: PublicService; round: number }) {
  const [current, setCurrent] = useState<ServiceFrame>(),
    [incoming, setIncoming] = useState<ServiceFrame>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const previewRevision = useRef(0);
  const request = useRef<AbortController | undefined>(undefined);
  const url = service.url as string;
  const refresh = useCallback(async () => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    const revision = ++previewRevision.current;
    setIncoming(undefined);
    setError('');
    setBusy(true);
    try {
      const image = await api<ServiceMedia>(url + '?mode=json', {
        signal: controller.signal,
      });
      if (!controller.signal.aborted) setIncoming({ image, revision });
    } catch (e: any) {
      if (!controller.signal.aborted) {
        setCurrent(undefined);
        setError(e.message);
      }
    } finally {
      if (request.current === controller) {
        request.current = undefined;
        setBusy(false);
      }
    }
  }, [url]);
  useEffect(() => {
    let disposed = false;
    queueMicrotask(() => {
      if (!disposed) void refresh();
    });
    return () => {
      disposed = true;
      previewRevision.current++;
      request.current?.abort();
      request.current = undefined;
    };
  }, [refresh, round]);
  const onReady = useCallback((frame: ServiceFrame) => {
    if (frame.revision !== previewRevision.current) return;
    setCurrent(frame);
    setIncoming(undefined);
  }, []);
  const onFailure = useCallback((frame: ServiceFrame) => {
    if (frame.revision !== previewRevision.current) return;
    setIncoming(undefined);
    setError(
      frame.image.format === 'mp4' ? '视频加载失败，请刷新重试' : '预览图片加载失败，请刷新重试',
    );
  }, []);
  const mediaLabel =
    service.mediaType === 'video' ? '视频' : service.mediaType === 'mixed' ? '媒体' : '图片';
  return (
    <article className="service-card" aria-busy={busy || !!incoming}>
      <div className="service-preview">
        <div className="image-thumb">
          {!current && (
            <span className="service-empty">
              <Images size={28} />
            </span>
          )}
          {[current, incoming].map(
            (frame) =>
              frame && (
                <ServiceImage
                  key={frame.revision}
                  frame={frame}
                  incoming={frame === incoming}
                  onReady={onReady}
                  onFailure={onFailure}
                />
              ),
          )}
        </div>
        <button
          type="button"
          className="service-refresh-area"
          aria-label={`刷新 ${service.name} ${mediaLabel}`}
          aria-disabled={busy || undefined}
          onClick={() => void refresh()}
        />
        {(error || (!current && !incoming)) && (
          <span className="service-preview-status" role="status">
            {busy ? `正在选择${mediaLabel}…` : error || `暂无可用${mediaLabel}`}
          </span>
        )}
        <button
          className="refresh-button"
          aria-label={`刷新 ${service.name} 预览`}
          aria-disabled={busy || undefined}
          onClick={() => void refresh()}
        >
          <RefreshCw size={16} className={busy || incoming ? 'spin' : ''} />
        </button>
      </div>
      <div className="service-card-content">
        <div className="service-title">
          <h3>{service.name}</h3>
          <Link to={`/docs?endpoint=${encodeURIComponent(service.url)}`}>
            接口文档 <ArrowUpRight size={16} />
          </Link>
        </div>
        <p>{service.description || `从公开资源中随机获取${mediaLabel}。`}</p>
        <CopyButton
          className="service-endpoint"
          label={`复制 ${service.name} API 地址`}
          value={absolute(service.url)}
          success="API 地址已复制"
        >
          <b>GET</b>
          <code>{service.url}</code>
        </CopyButton>
      </div>
    </article>
  );
}
export function Home() {
  const { data, error, loading } = useData<{ items: PublicService[] }>('public/services');
  const site = useSiteSettings();
  const [round, setRound] = useState(0);
  const [failed, setFailed] = useState<string[]>([]);
  const background =
    site?.homeBackgroundUrl && !failed.includes(site.homeBackgroundUrl)
      ? site.homeBackgroundUrl
      : '/coast.webp';
  const customTitle = site?.title && site.title !== 'XHImg' ? site.title : '';
  const slogan = '一次整理，随处调用。';
  const description =
    site?.description && (customTitle || site.description !== slogan)
      ? site.description
      : '浏览公开图库，用一行代码为你的网站接入随机图片。';
  const services = data?.items ?? [];
  return (
    <main className="home-page">
      <section className="home-banner" aria-labelledby="home-title">
        {!failed.includes(background) && (
          <img
            key={background}
            className="home-banner-image"
            src={background}
            alt=""
            fetchPriority="high"
            onLoad={(e) => (e.currentTarget.dataset.loaded = 'true')}
            onError={() => setFailed((old) => [...old, background])}
          />
        )}
        <div className="wrap home-banner-content">
          <h1 id="home-title" className="home-identity">
            {customTitle || (
              <>
                一次整理，<span>随处调用。</span>
              </>
            )}
          </h1>
          <p>{description}</p>
          <div className="home-links">
            <Link className="btn primary" to="/gallery">
              <Images size={19} />
              图库预览
            </Link>
            <Link className="btn" to="/docs">
              <Code2 size={19} />
              API 文档
            </Link>
          </div>
        </div>
      </section>
      <section className="wrap home-services" aria-labelledby="services-title">
        <div className="heading">
          <h2 id="services-title">随机图片 API</h2>
          <span className="count">
            {loading ? '正在加载服务' : `${services.length} 个公开服务`}
          </span>
          {services.length > 0 && (
            <button className="refresh-all" onClick={() => setRound((value) => value + 1)}>
              <Shuffle key={round} size={16} />
              换一组
            </button>
          )}
        </div>
        {loading ? (
          <Busy />
        ) : error ? (
          <div role="alert" className="empty">
            {error}
          </div>
        ) : services.length ? (
          <div className="service-grid">
            {services.map((service) => (
              <ServiceCard key={service.id} service={service} round={round} />
            ))}
          </div>
        ) : (
          <div className="empty bordered">
            <Shuffle size={32} />
            <h3>暂无公开服务</h3>
            <p>管理员启用公开随机图服务后，会自动展示在这里。</p>
          </div>
        )}
      </section>
    </main>
  );
}

const GALLERY_PAGE_SIZE = 40;
type GalleryPage = { items: ImageInfo[]; total: number };

function useGalleryPages(query: string) {
  const first = useData<GalleryPage>(`public/images?${query}&page=1`);
  const [appended, setAppended] = useState<GalleryPage & { page: number }>();
  const [appending, setAppending] = useState(false);
  const [appendError, setAppendError] = useState('');
  const currentPage = appended?.page ?? 1;
  const data = first.data && (appended ?? first.data);

  useEffect(() => {
    setAppended(undefined);
    setAppending(false);
    setAppendError('');
  }, [query]);

  useEffect(() => {
    if (!appending || !data) return;
    const controller = new AbortController();
    const next = currentPage + 1;
    api<GalleryPage>(`public/images?${query}&page=${next}`, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        // New uploads can move the last item of one page onto the next.
        const seen = new Set(data.items.map((item) => item.id));
        const added = result.items.filter((item) => !seen.has(item.id));
        setAppended({ page: next, items: [...data.items, ...added], total: result.total });
        setAppending(false);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setAppendError(error.message || '加载失败');
        setAppending(false);
      });
    return () => controller.abort();
  }, [appending, data, query, currentPage]);

  function append() {
    setAppendError('');
    setAppending(true);
  }
  const hasMore = !!data?.items.length && currentPage * GALLERY_PAGE_SIZE < data.total;
  return { ...first, data, hasMore, append, appending, appendError };
}

export function Gallery() {
  const [compact, setCompact] = useState(false);
  const marker = useActiveMarker();
  const input = useRef<HTMLInputElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const keyboardAppend = useRef<number | null>(null);
  const folders = useData<{ items: { id: string; name: string }[] }>('public/folders');
  const [params, setParams] = useSearchParams();
  const folder = params.get('folderId') ?? '';
  const requestedType = params.get('mediaType');
  const mediaType = requestedType === 'image' || requestedType === 'video' ? requestedType : '';
  const filter = params.get('search') ?? '';
  const requestedSort = params.get('sort') ?? 'newest';
  const sort = ['newest', 'oldest', 'name'].includes(requestedSort) ? requestedSort : 'newest';
  const [search, setSearch] = useState(filter);
  const [preview, setPreview] = useState<number>();
  const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    if (params.has('page')) {
      const next = new URLSearchParams(params);
      next.delete('page');
      setParams(next, { replace: true });
    }
    setSearch(params.get('search') ?? '');
    return () => clearTimeout(searchTimer.current);
  }, [params, setParams]);
  const updateParams = (changes: Record<string, string>) => {
    clearTimeout(searchTimer.current);
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(changes)) {
          if (!value || (key === 'sort' && value === 'newest')) next.delete(key);
          else next.set(key, value);
        }
        return next;
      },
      { replace: true },
    );
  };
  const query = new URLSearchParams({
    folderId: folder,
    search: filter,
    sort,
    ...(mediaType ? { mediaType } : {}),
  });
  const { data, error, loading, reload, hasMore, append, appending, appendError } = useGalleryPages(
    query.toString(),
  );
  useLayoutEffect(() => {
    if (appending || keyboardAppend.current === null) return;
    const firstNew = grid.current?.children[keyboardAppend.current];
    keyboardAppend.current = null;
    if (
      document.activeElement === document.body ||
      document.activeElement?.matches('.gallery-append')
    )
      firstNew?.querySelector('button')?.focus({ preventScroll: true });
  }, [appending]);
  const filtered = !!(folder || filter || mediaType);
  function resetFilters() {
    setSearch('');
    updateParams({ search: '', folderId: '', mediaType: '', sort: 'newest' });
    input.current?.focus();
  }
  return (
    <main className="wrap inner gallery-page">
      <div className="heading">
        <h1>公开图库</h1>
        <span className="count" aria-live="polite">
          {data && `${data.total} 项资源`}
        </span>
        <div className="gallery-actions">
          {(filtered || search || sort !== 'newest') && (
            <button
              className="gallery-reset"
              aria-label="清除筛选"
              title="清除筛选"
              onClick={resetFilters}
            >
              <RotateCcw size={15} />
              <span>清除筛选</span>
            </button>
          )}
          <div className="segmented" role="group" aria-label="图库布局">
            <button
              ref={!compact ? marker : undefined}
              aria-label="自适应布局"
              title="自适应布局"
              aria-pressed={!compact}
              onClick={() => setCompact(false)}
            >
              <GalleryHorizontal size={18} />
            </button>
            <button
              ref={compact ? marker : undefined}
              aria-label="紧凑网格"
              title="紧凑网格"
              aria-pressed={compact}
              onClick={() => setCompact(true)}
            >
              <Grid3X3 size={18} />
            </button>
          </div>
        </div>
      </div>
      <div className="filters" role="search" aria-label="筛选图库">
        <SearchInput
          className="gallery-search"
          inputRef={input}
          aria-label="搜索图片名称或标签"
          placeholder="搜索名称或标签"
          maxLength={120}
          value={search}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              updateParams({ search });
            }
          }}
          onValueChange={(value) => {
            setSearch(value);
            clearTimeout(searchTimer.current);
            if (!value) updateParams({ search: '' });
            else searchTimer.current = setTimeout(() => updateParams({ search: value }), 300);
          }}
        />
        <div className="gallery-select" data-filtered={!!folder}>
          <FolderOpen size={17} aria-hidden="true" />
          <Select
            aria-label="筛选文件夹"
            value={folder}
            onChange={(e) => {
              updateParams({ folderId: e.target.value, search });
            }}
          >
            <option value="">所有文件夹</option>
            {folder && !folders.data?.items.some((f) => f.id === folder) && (
              <option value={folder} disabled>
                {folders.loading ? '加载中…' : '文件夹不可用'}
              </option>
            )}
            {folders.data?.items.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="gallery-select" data-filtered={!!mediaType}>
          <ListFilter size={17} aria-hidden="true" />
          <Select
            aria-label="筛选媒体类型"
            value={mediaType}
            onChange={(e) => updateParams({ mediaType: e.target.value, search })}
          >
            <option value="">全部媒体</option>
            <option value="image">仅图片</option>
            <option value="video">仅视频</option>
          </Select>
        </div>
        <div className="gallery-select" data-filtered={sort !== 'newest'}>
          <ArrowDownWideNarrow size={17} aria-hidden="true" />
          <Select
            aria-label="图片排序"
            value={sort}
            onChange={(e) => {
              updateParams({ sort: e.target.value, search });
            }}
          >
            <option value="newest">最新上传</option>
            <option value="oldest">最早上传</option>
            <option value="name">按名称</option>
          </Select>
        </div>
      </div>
      {folders.error && (
        <div className="gallery-warning" role="alert">
          文件夹加载失败<button onClick={folders.reload}>重新加载</button>
        </div>
      )}
      {loading ? (
        <div
          className="gallery-grid gallery-skeleton"
          data-compact={compact}
          role="status"
          aria-label="正在加载图库"
        >
          {Array.from({ length: compact ? 8 : 6 }, (_, i) => (
            <div key={i} />
          ))}
        </div>
      ) : error ? (
        <div className="empty" role="alert">
          <ImageOff size={34} />
          <h3>图库加载失败</h3>
          <p>{error}</p>
          <Button variant="secondary" onClick={reload}>
            <RefreshCw size={15} />
            重新加载
          </Button>
        </div>
      ) : data?.items.length ? (
        <div className="gallery-grid" data-compact={compact} ref={grid}>
          {data.items.map((image, index) => (
            <article
              key={image.id}
              className="gallery-item"
              style={
                {
                  '--ratio':
                    image.width && image.height
                      ? Math.max(0.65, Math.min(2.4, image.width / image.height))
                      : 1.5,
                  animationDelay: `${Math.min(index, 6) * 30}ms`,
                } as React.CSSProperties
              }
            >
              <Thumbnail
                image={image}
                actionLabel={
                  image.format === 'mp4'
                    ? `播放视频：${image.description || image.name}`
                    : image.description
                      ? `查看图片：${image.description}`
                      : `查看 ${image.name}`
                }
                previewHint
                onClick={() => {
                  clearTimeout(searchTimer.current);
                  setPreview(index);
                }}
              />
            </article>
          ))}
        </div>
      ) : (
        <div className="empty" role="status">
          {filtered ? (
            <>
              <SearchX size={34} />
              <h3>没有找到匹配的资源</h3>
              <p>试试其他关键词，或调整文件夹和媒体类型。</p>
              <Button variant="secondary" onClick={resetFilters}>
                查看全部资源
              </Button>
            </>
          ) : (
            <>
              <Images size={34} />
              <h3>暂无公开资源</h3>
              <p>公开的图片和视频会显示在这里。</p>
            </>
          )}
        </div>
      )}
      {hasMore && (
        <div className="gallery-paging">
          <Button
            className="gallery-append"
            variant="secondary"
            onClick={(event) => {
              if (appending) return;
              if (event.detail === 0 && data) keyboardAppend.current = data.items.length;
              append();
            }}
            aria-disabled={appending || undefined}
            aria-busy={appending}
          >
            {appending ? <RefreshCw className="spin" size={16} /> : <ArrowDown size={16} />}
            {appending ? '加载中…' : appendError ? '重试加载' : '加载更多'}
          </Button>
          {appendError && <span role="alert">{appendError}</span>}
        </div>
      )}
      {preview !== undefined && data?.items[preview] && (
        <GalleryViewer
          items={data.items}
          initialIndex={preview}
          folders={folders.data?.items}
          close={() => {
            setPreview(undefined);
            if (search !== filter) updateParams({ search });
          }}
        />
      )}
    </main>
  );
}
const docsSections = [
  { id: 'random-images', title: '随机服务', icon: Shuffle },
  { id: 'authorized-upload', title: '授权上传', icon: Upload },
  { id: 'private-resources', title: '私有访问', icon: KeyRound },
  { id: 'errors-and-limits', title: '错误处理', icon: CircleAlert },
];

function DocsNav() {
  const [active, setActive] = useState(docsSections[0].id);
  useEffect(() => {
    const sections = docsSections.map(({ id }) => document.getElementById(id)!);
    sections
      .find((section) => section.id === location.hash.slice(1))
      ?.scrollIntoView({ behavior: 'instant' });
    function updateSection() {
      const atEnd =
        window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      const current = sections.filter((section) => section.getBoundingClientRect().top <= 100);
      setActive((atEnd ? sections : current).at(-1)?.id ?? sections[0].id);
    }
    updateSection();
    window.addEventListener('scroll', updateSection, { passive: true });
    window.addEventListener('resize', updateSection);
    return () => {
      window.removeEventListener('scroll', updateSection);
      window.removeEventListener('resize', updateSection);
    };
  }, []);
  return (
    <aside>
      <b>
        <BookOpen size={20} /> API 文档
      </b>
      <nav className="docs-toc" aria-label="文档目录">
        {docsSections.map(({ id, title, icon: Icon }) => (
          <a key={id} href={`#${id}`} aria-current={active === id ? 'location' : undefined}>
            <Icon size={17} />
            {title}
          </a>
        ))}
      </nav>
      <a className="docs-spec" href="/api/v1/openapi.json" target="_blank" rel="noreferrer">
        <FileJson size={17} /> OpenAPI <ArrowUpRight size={15} />
      </a>
    </aside>
  );
}

const responseModes = {
  image: { label: '图片直出', short: '图片', hint: '直接返回图片内容，可用作网页图片或背景。' },
  json: { label: 'JSON', short: 'JSON', hint: '返回资源地址、格式、尺寸和缩略图等信息。' },
  redirect: { label: '302 跳转', short: '302', hint: '通过 Location 响应头跳转到本次选中的资源。' },
  video: {
    label: '视频地址',
    short: '视频',
    hint: '只抽取 MP4。用返回的固定地址播放和拖动进度，避免重复抽取。',
  },
  default: {
    label: '服务默认',
    short: '默认',
    hint: '不指定 mode，使用管理员为当前服务设置的默认响应。',
  },
};
type ResponseMode = keyof typeof responseModes;

function requestExamples(url: string, mode: ResponseMode) {
  const json = mode === 'json' || mode === 'video';
  const examples: Record<string, string> = {};
  if (mode === 'image') examples.HTML = `<img src="${url}" alt="随机图片" />`;
  examples.cURL = json ? `curl '${url}'` : `curl -L '${url}' -o resource`;
  const result =
    mode === 'video'
      ? `const video = await response.json();\ndocument.querySelector('video').src = new URL(video.url, response.url).href;`
      : mode === 'json'
        ? `const item = await response.json();\nconsole.log(new URL(item.url, response.url).href, item.width, item.height);`
        : `const data = await response.blob();\nconsole.log(data.type, data.size);`;
  examples.JavaScript = `const response = await fetch('${url}');\nif (!response.ok) throw new Error('资源暂不可用');\n${result}`;
  examples.Python = `import requests\n\nresponse = requests.get('${url}', timeout=30)\nresponse.raise_for_status()\n${json ? "print(response.json()['url'])" : "with open('resource', 'wb') as file:\n    file.write(response.content)"}`;
  return examples;
}

function RandomDocs() {
  const marker = useActiveMarker();
  const [params, setParams] = useSearchParams();
  const { data, loading, error, reload } = useData<{ items: PublicService[] }>('public/services');
  const requested = params.get('endpoint') ?? '';
  const services = data?.items ?? [];
  const endpoint = /^\/api\/v1\/(?:random(?:\/[\w-]+)?|folders\/[\w-]+\/random)$/.test(requested)
    ? requested
    : (services[0]?.url ?? '/api/v1/random');
  const service = services.find((s) => s.url === endpoint);
  const mediaLabel = { image: '图片', video: '视频', mixed: '媒体' }[service?.mediaType ?? 'mixed'];
  const [selectedMode, setMode] = useState<ResponseMode>('image');
  const modes = (Object.keys(responseModes) as ResponseMode[]).filter((mode) => {
    if (mode === 'image') return service?.mediaType !== 'video';
    if (mode === 'video') return service?.mediaType !== 'image';
    return true;
  });
  const mode = modes.includes(selectedMode) ? selectedMode : modes[0];
  const query =
    mode === 'video' ? '?mode=json&mediaType=video' : mode === 'default' ? '' : `?mode=${mode}`;
  const url = absolute(endpoint + query);
  return (
    <section id="random-images">
      <h1>随机{mediaLabel} API</h1>
      <p>公开服务无需密钥。选择响应方式后，可直接打开接口或复制示例代码。</p>
      <div className="docs-console">
        <div className="docs-controls">
          <div>
            <label htmlFor="docs-service">选择服务</label>
            <Select
              id="docs-service"
              aria-label="选择随机服务"
              value={endpoint}
              disabled={!services.length}
              onChange={(e) => setParams({ endpoint: e.target.value }, { replace: true })}
            >
              {!service && (
                <option value={endpoint} disabled>
                  {loading ? '正在加载…' : '示例接口'}
                </option>
              )}
              {services.map((s) => (
                <option key={s.id} value={s.url}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <span>响应方式</span>
            <div className="tabs" role="group" aria-label="响应方式">
              {modes.map((key) => (
                <button
                  key={key}
                  aria-label={responseModes[key].label}
                  ref={mode === key ? marker : undefined}
                  aria-pressed={mode === key}
                  onClick={() => setMode(key)}
                >
                  <span>{responseModes[key].label}</span>
                  <span className="mode-short">{responseModes[key].short}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
        {error ? (
          <p role="alert">
            服务列表加载失败，当前仅展示示例。<button onClick={reload}>重新加载</button>
          </p>
        ) : (
          !loading &&
          !service && (
            <p role="status">
              {requested
                ? '该地址未列入公开服务，请确认服务已启用并具备访问权限。'
                : '暂无公开服务，下方为调用示例。'}
            </p>
          )
        )}
        <div className="docs-request">
          <div>
            <strong>GET</strong>
            <code>{url}</code>
            <CopyButton
              key={url}
              className="icon"
              label="复制请求地址"
              value={url}
              success="已复制请求地址"
            />
          </div>
          {service && (
            <Button asChild>
              <a href={url} target="_blank" rel="noreferrer">
                打开接口 <ArrowUpRight size={16} />
              </a>
            </Button>
          )}
        </div>
        <p aria-live="polite">
          <Info size={15} />
          {responseModes[mode].hint}
        </p>
        <Code examples={requestExamples(url, mode)} />
      </div>
      <details className="api-meta">
        <summary>接口地址与认证</summary>
        <dl className="docs-meta">
          <div>
            <dt>基础地址</dt>
            <dd>
              <code>{absolute('/api/v1')}</code>
            </dd>
          </div>
          <div>
            <dt>认证请求头</dt>
            <dd>
              <code>Authorization: Bearer &lt;API_KEY&gt;</code>
            </dd>
          </div>
          <div>
            <dt>媒体筛选</dt>
            <dd>
              混合服务使用 JSON 或 302 跳转时，可加 <code>mediaType=image</code> 或{' '}
              <code>mediaType=video</code> 指定类型。
            </dd>
          </div>
        </dl>
      </details>
    </section>
  );
}

export function Docs() {
  return (
    <main className="wrap inner docs-page">
      <DocsNav />
      <div className="docs-body">
        <RandomDocs />
        <section id="authorized-upload">
          <h2>授权上传</h2>
          <p>
            使用具有目标文件夹 <code>upload</code> 权限的 API
            Key。每次提交一个文件，替换示例中的文件夹 ID、密钥和文件名。
          </p>
          <Code
            examples={{
              图片上传: `curl -X POST '${absolute('/api/v1/upload')}?folderId=YOUR_FOLDER_ID&visibility=private' \\\n  -H 'Authorization: Bearer YOUR_API_KEY' \\\n  -F 'file=@photo.jpg'`,
              视频上传: `curl -X POST '${absolute('/api/v1/upload')}?folderId=YOUR_FOLDER_ID&visibility=private&mediaType=video' \\\n  -H 'Authorization: Bearer YOUR_API_KEY' \\\n  -F 'file=@video.mp4'`,
              文件夹接口:
                'POST /api/v1/folders/{folderId}/upload\nGET /api/v1/folders/{folderId}/images?page=1&limit=40',
            }}
          />
          <dl className="docs-meta">
            <div>
              <dt>图片</dt>
              <dd>
                支持 JPG、PNG、WebP 和 GIF，默认上限 100 MiB。GIF 原样保存，最多 500 帧，合计不超过
                4000 万像素。
              </dd>
            </div>
            <div>
              <dt>视频</dt>
              <dd>
                使用 <code>mediaType=video</code> 上传 H.264 编码的 MP4，可带 AAC 音轨，默认上限 500
                MiB。
              </dd>
            </div>
            <div>
              <dt>上传结果</dt>
              <dd>
                201 表示上传完成。若图片需处理或 AI 分类，返回 202，使用 <code>statusUrl</code>{' '}
                查询进度，直到状态为 <code>ready</code>。
              </dd>
            </div>
          </dl>
        </section>
        <section id="private-resources">
          <h2>私有资源与签名链接</h2>
          <p>
            在服务端通过请求头传递密钥。读取私有资源需要 <code>read</code>、
            <code>private:read</code> 和对应文件夹的授权。调用私有随机服务还需 <code>random</code>{' '}
            和服务范围授权。
          </p>
          <Code
            examples={{
              cURL: `curl '${absolute('/api/v1/random/YOUR_SERVICE_ID')}?mode=json' \\\n  -H 'Authorization: Bearer YOUR_API_KEY'`,
            }}
          />
          <p>
            网页中只使用授权请求返回的短期签名地址，请勿公开分享。站内签名默认有效 5
            分钟，撤销密钥、变更权限或停用服务后会失效。已签发的 S3 地址可能继续有效至到期。
          </p>
        </section>
        <section id="errors-and-limits">
          <h2>错误与限流</h2>
          <p>
            根据 HTTP 状态码判断原因。排查具体请求时，可用 <code>requestId</code> 定位问题。
          </p>
          <div className="docs-table">
            <table aria-label="错误状态码">
              <thead>
                <tr>
                  <th scope="col">状态码</th>
                  <th scope="col">含义</th>
                  <th scope="col">处理建议</th>
                </tr>
              </thead>
              <tbody>
                {[
                  [400, '参数无效', '核对响应方式与媒体类型是否匹配。'],
                  [401, '未授权', '检查请求头中的密钥是否有效。'],
                  [403, '权限不足', '检查密钥权限和授权范围。'],
                  [404, '资源不可用', '确认服务已启用，且有符合条件的资源。'],
                  [413, '文件过大', '查看站点上传限制，减小文件后重试。'],
                  [415, '格式不支持', '检查文件格式及视频编码。'],
                  [429, '请求过频', '降低频率，检查密钥和服务各自的每分钟限额。'],
                  [503, '服务暂不可用', '稍后重试，或联系管理员检查存储和视频工具。'],
                ].map(([status, meaning, advice]) => (
                  <tr key={status}>
                    <td>
                      <code>{status}</code>
                    </td>
                    <td>{meaning}</td>
                    <td>{advice}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Code
            examples={{
              JSON: JSON.stringify(
                {
                  error: {
                    code: 'NO_CANDIDATES',
                    message: '没有符合条件的可用媒体',
                    requestId: 'req-1',
                  },
                },
                null,
                2,
              ),
            }}
          />
          <Button asChild variant="secondary">
            <a href="/api/v1/openapi.json" target="_blank" rel="noreferrer">
              查看 OpenAPI 接口清单 <ArrowUpRight size={15} />
            </a>
          </Button>
        </section>
      </div>
    </main>
  );
}

function Code({ examples }: { examples: Record<string, string> }) {
  const languages = Object.keys(examples);
  const [selected, setSelected] = useState('');
  const language = examples[selected] ? selected : languages[0];
  const text = examples[language];
  const isUrl = (token: string) => /^(?:https?:\/\/|\/api\/v1\/)/.test(token);
  const tokens = text.split(
    /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|https?:\/\/[^\s"'<>\\]+|\/api\/v1\/[^\s"'<>\\]+|\b(?:GET|POST|PUT|DELETE)\b)/g,
  );
  return (
    <div className="code-block">
      <div className="code-tools">
        {languages.length > 1 ? (
          <div role="group" aria-label="切换调用示例">
            {languages.map((name) => (
              <button key={name} aria-pressed={language === name} onClick={() => setSelected(name)}>
                {name}
              </button>
            ))}
          </div>
        ) : (
          <span>{language}</span>
        )}
        <CopyButton
          key={text}
          className="icon"
          label="复制代码"
          value={text}
          success="已复制代码"
        />
      </div>
      <pre tabIndex={0} aria-label="示例代码">
        <code key={text}>
          {tokens.map((token, index) => {
            if (isUrl(token))
              return (
                <span className="tok-url" key={index}>
                  {token}
                </span>
              );
            if (/^["']/.test(token))
              return (
                <span className="tok-str" key={index}>
                  {token
                    .split(/(https?:\/\/[^\s"'<>\\]+|\/api\/v1\/[^\s"'<>\\]+)/g)
                    .map((part, i) =>
                      isUrl(part) ? (
                        <span className="tok-url" key={i}>
                          {part}
                        </span>
                      ) : (
                        part
                      ),
                    )}
                </span>
              );
            if (/^(GET|POST|PUT|DELETE)$/.test(token))
              return (
                <span className="tok-method" key={index}>
                  {token}
                </span>
              );
            return token;
          })}
        </code>
      </pre>
    </div>
  );
}
