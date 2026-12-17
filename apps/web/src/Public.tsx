import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Shuffle,
  Copy,
  ArrowUpRight,
  Images,
  Search,
  RefreshCw,
  Code2,
  BookOpen,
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
  X,
  Pause,
  Play,
} from 'lucide-react';
import { api, useData, useNotice, copy, absolute } from './api';
import { Select, Pagination, Button, Busy } from './components/ui';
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

export function Gallery() {
  const [compact, setCompact] = useState(false);
  const marker = useActiveMarker();
  const heading = useRef<HTMLHeadingElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const folders = useData<{ items: { id: string; name: string }[] }>('public/folders');
  const [params, setParams] = useSearchParams();
  const folder = params.get('folderId') ?? '';
  const requestedType = params.get('mediaType');
  const mediaType = requestedType === 'image' || requestedType === 'video' ? requestedType : '';
  const filter = params.get('search') ?? '';
  const requestedSort = params.get('sort') ?? 'newest';
  const sort = ['newest', 'oldest', 'name'].includes(requestedSort) ? requestedSort : 'newest';
  const requestedPage = Number(params.get('page') ?? 1);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const [search, setSearch] = useState(filter);
  const [preview, setPreview] = useState<number>();
  const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    setSearch(params.get('search') ?? '');
    return () => clearTimeout(searchTimer.current);
  }, [params]);
  const updateParams = (changes: Record<string, string>) => {
    clearTimeout(searchTimer.current);
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(changes)) {
          if (!value || (key === 'page' && value === '1') || (key === 'sort' && value === 'newest'))
            next.delete(key);
          else next.set(key, value);
        }
        return next;
      },
      { replace: true },
    );
  };
  const { data, error, loading, reload } = useData<{ items: ImageInfo[]; total: number }>(
    `public/images?${new URLSearchParams({ folderId: folder, search: filter, sort, page: String(page), ...(mediaType ? { mediaType } : {}) })}`,
  );
  const filtered = !!(folder || filter || mediaType);
  function resetFilters() {
    setSearch('');
    updateParams({ search: '', folderId: '', mediaType: '', sort: 'newest', page: '1' });
    input.current?.focus();
  }
  function changePage(next: number) {
    updateParams({ page: String(next) });
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  return (
    <main className="wrap inner gallery-page">
      <div className="heading">
        <h1 ref={heading} tabIndex={-1}>
          公开图库
        </h1>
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
        <div className="gallery-search">
          <Search size={18} aria-hidden="true" />
          <input
            ref={input}
            type="search"
            aria-label="搜索图片名称或标签"
            placeholder="搜索名称或标签"
            maxLength={120}
            value={search}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                updateParams({ search, page: '1' });
              }
            }}
            onChange={(e) => {
              const value = e.target.value;
              setSearch(value);
              clearTimeout(searchTimer.current);
              searchTimer.current = setTimeout(
                () => updateParams({ search: value, page: '1' }),
                300,
              );
            }}
          />
          {search && (
            <button
              aria-label="清空搜索"
              onClick={() => {
                setSearch('');
                updateParams({ search: '', page: '1' });
                input.current?.focus();
              }}
            >
              <X size={16} />
            </button>
          )}
        </div>
        <div className="gallery-select" data-filtered={!!folder}>
          <FolderOpen size={17} aria-hidden="true" />
          <Select
            aria-label="筛选文件夹"
            value={folder}
            onChange={(e) => {
              updateParams({ folderId: e.target.value, search, page: '1' });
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
            onChange={(e) => updateParams({ mediaType: e.target.value, search, page: '1' })}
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
              updateParams({ sort: e.target.value, search, page: '1' });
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
        <div className="gallery-grid" data-compact={compact}>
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
          {page > 1 ? (
            <>
              <Images size={34} />
              <h3>这一页没有资源</h3>
              <Button variant="secondary" onClick={() => changePage(1)}>
                返回第一页
              </Button>
            </>
          ) : filtered ? (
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
      {data && data.total > 40 && data.items.length > 0 && (
        <Pagination total={data.total} page={page} onChange={changePage} />
      )}
      {preview !== undefined && data?.items[preview] && (
        <GalleryViewer
          items={data.items}
          initialIndex={preview}
          folders={folders.data?.items}
          close={() => {
            setPreview(undefined);
            if (search !== filter) updateParams({ search, page: '1' });
          }}
        />
      )}
    </main>
  );
}
export function Docs() {
  const marker = useActiveMarker();
  const [params, setParams] = useSearchParams();
  const { data } = useData<{ items: PublicService[] }>('public/services');
  const requested = params.get('endpoint') ?? '';
  const services = data?.items ?? [];
  const safeEndpoint = /^\/api\/v1\/(?:random(?:\/[\w-]+)?|folders\/[\w-]+\/random)$/.test(
    requested,
  )
    ? requested
    : (services[0]?.url ?? '/api/v1/random');
  const mediaType = services.find((s) => s.url === safeEndpoint)?.mediaType;
  const videoOnly = mediaType === 'video';
  const bodyRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const selected = bodyRef.current?.querySelector<HTMLElement>('.tabs [aria-pressed="true"]');
    const tabs = selected?.parentElement;
    if (!selected || !tabs || tabs.scrollWidth <= tabs.clientWidth) return;
    tabs.scrollLeft = selected.offsetLeft - (tabs.clientWidth - selected.offsetWidth) / 2;
  }, [data, safeEndpoint]);
  const [toc, setToc] = useState<{ id: string; title: string }[]>([]);
  const [activeSection, setActiveSection] = useState('');
  useEffect(() => {
    const sections = Array.from(
      bodyRef.current?.querySelectorAll<HTMLElement>('section[id]') ?? [],
    );
    setToc(
      sections.map((section) => ({
        id: section.id,
        title: section.querySelector('h1, h2')?.textContent ?? '',
      })),
    );
    setActiveSection(sections[0]?.id ?? '');
    const observer = new IntersectionObserver(
      () => {
        const offset = window.matchMedia('(max-width: 900px)').matches ? 96 : 32;
        const current = sections.find((section) => {
          const bounds = section.getBoundingClientRect();
          return bounds.bottom > offset && bounds.top < window.innerHeight * 0.45;
        });
        if (current) setActiveSection(current.id);
        else if (sections[0] && sections[0].getBoundingClientRect().top >= offset)
          setActiveSection(sections[0].id);
      },
      { rootMargin: '-32px 0px -55% 0px', threshold: 0 },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const link = document.querySelector<HTMLElement>('.docs-toc [aria-current="location"]');
    const nav = link?.parentElement;
    if (!link || !nav) return;
    if (link.offsetLeft < nav.scrollLeft) nav.scrollLeft = link.offsetLeft;
    else if (link.offsetLeft + link.offsetWidth > nav.scrollLeft + nav.clientWidth)
      nav.scrollLeft = link.offsetLeft + link.offsetWidth - nav.clientWidth;
  }, [activeSection]);
  return (
    <main className="wrap inner docs-page">
      <aside>
        <b>
          <BookOpen size={18} /> API 文档
        </b>
        <nav className="docs-toc" aria-label="文档目录">
          {toc.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              aria-current={activeSection === item.id ? 'location' : undefined}
              onClick={() => setActiveSection(item.id)}
            >
              {item.title}
            </a>
          ))}
        </nav>
      </aside>
      <div className="docs-body" ref={bodyRef}>
        <section id="random-images">
          <h1>随机图片</h1>
          <p>公开服务无需密钥。选择服务后，复制下方示例即可在网页中引用。</p>
          {services.length > 0 && (
            <div className="tabs" role="group" aria-label="选择随机服务">
              {services.map((service) => (
                <button
                  key={service.id}
                  ref={service.url === safeEndpoint ? marker : undefined}
                  aria-pressed={service.url === safeEndpoint}
                  onClick={() => setParams({ endpoint: service.url }, { replace: true })}
                >
                  {service.name}
                </button>
              ))}
            </div>
          )}
          <details className="api-meta">
            <summary>接口地址与认证</summary>
            <dl className="docs-meta">
              <div>
                <dt>Base URL</dt>
                <dd>
                  <code>{absolute('/api/v1')}</code>
                </dd>
              </div>
              <div>
                <dt>Auth</dt>
                <dd>
                  <code>Authorization: Bearer &lt;API_KEY&gt;</code>
                </dd>
              </div>
              <div>
                <dt>Response</dt>
                <dd>
                  <code>image/* · 302 · application/json</code>
                </dd>
              </div>
            </dl>
          </details>
          <div key={safeEndpoint} className="examples">
            <h3>请求方式</h3>
            <p>
              {videoOnly
                ? '使用 302 跳转到视频，或通过 JSON 获取播放地址。'
                : '使用 mode=image 直接返回图片，也可以通过 302 跳转或 JSON 获取资源地址。'}
            </p>
            <Code
              text={
                videoOnly
                  ? `GET ${safeEndpoint}?mode=redirect\nGET ${safeEndpoint}?mode=json`
                  : `# 使用服务的默认响应\nGET ${safeEndpoint}\n\n# 直接返回图片\nGET ${safeEndpoint}?mode=image\n\n# 302 跳转\nGET ${safeEndpoint}?mode=redirect\n\n# 返回 JSON\nGET ${safeEndpoint}?mode=json`
              }
            />
            {!videoOnly && (
              <>
                <h3>用作网页图片</h3>
                <Code text={`<img src="${absolute(safeEndpoint)}?mode=image" alt="随机图片" />`} />
              </>
            )}
            {mediaType !== 'image' && (
              <>
                <h3>播放随机视频</h3>
                <p>仅视频或混合服务可返回 MP4。先抽取一次，再用返回的固定地址播放或拖动进度。</p>
                <Code
                  text={`const response = await fetch('${safeEndpoint}?mode=json&mediaType=video');\nif (!response.ok) throw new Error('视频暂不可用');\nconst video = await response.json();\ndocument.querySelector('video').src = video.url;`}
                />
              </>
            )}
            <h3>JavaScript</h3>
            <Code
              text={`const response = await fetch('${safeEndpoint}?mode=json');\nif (!response.ok) throw new Error('图片暂不可用');\nconst image = await response.json();\nconsole.log(image.url, image.width, image.height);`}
            />
            <h3>Python</h3>
            <Code
              text={`import requests\nresponse = requests.get('${absolute(safeEndpoint)}', params={'mode': 'json'})\nresponse.raise_for_status()\nprint(response.json()['url'])`}
            />
          </div>
        </section>
        <section id="authorized-upload">
          <h2>授权上传</h2>
          <p>
            每次请求一个文件。支持静态 JPG、PNG、WebP，以及静态和动态 GIF，默认上限 100
            MiB（后台可调低）。GIF 原样保存，最多 500 帧，所有帧合计最多 4000
            万像素。启用适用的图片处理或 AI 分类时，返回 202 及状态查询地址。
          </p>
          <Code
            text={`curl -X POST '${absolute('/api/v1/upload')}?folderId=YOUR_FOLDER_ID&visibility=private' \\\n  -H 'Authorization: Bearer YOUR_API_KEY' \\\n  -F 'file=@photo.jpg'\n\nPOST /api/v1/folders/{folderId}/upload\nGET /api/v1/folders/{folderId}/images?page=1&limit=40`}
          />
        </section>
        <section id="private-resources">
          <h2>私有资源与签名链接</h2>
          <p>
            使用 Authorization 请求头传递 API Key。私有图片读取需要 read、private:read
            及对应文件夹范围。私有随机服务还需要 random
            及服务范围。图片标签不便传递请求头时，使用授权 JSON 返回的短期签名地址；默认五分钟有效。
          </p>
          <Code
            text={`curl '${absolute(safeEndpoint)}?mode=json' \\\n  -H 'Authorization: Bearer YOUR_API_KEY'`}
          />
          <p>
            撤销密钥、修改权限或停用服务后，相关私有签名链接会失效。签名链接属于临时访问凭证，请勿公开分享。
          </p>
        </section>
        <section id="errors-and-limits">
          <h2>错误与限流</h2>
          <div className="docs-table" role="region" aria-label="错误状态码" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th scope="col">状态码</th>
                  <th scope="col">含义</th>
                </tr>
              </thead>
              <tbody>
                {[
                  [400, '参数无效'],
                  [401, '未授权'],
                  [403, '权限不足'],
                  [404, '不存在或无候选图片'],
                  [413, '文件过大'],
                  [415, '格式不支持'],
                  [429, '请求过频'],
                  [503, '存储暂不可用'],
                ].map(([status, meaning]) => (
                  <tr key={status}>
                    <td>{status}</td>
                    <td>{meaning}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Code
            text={
              '{"error":{"code":"NO_CANDIDATES","message":"没有符合条件的可用图片","requestId":"req-1"}}'
            }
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
function Code({ text }: { text: string }) {
  const language = text.startsWith('<')
    ? 'HTML'
    : text.startsWith('const')
      ? 'JavaScript'
      : text.startsWith('import')
        ? 'Python'
        : text.startsWith('curl')
          ? 'cURL'
          : text.startsWith('{')
            ? 'JSON'
            : 'HTTP';
  const isUrl = (token: string) => /^(?:https?:\/\/|\/api\/v1\/)/.test(token);
  const tokens = text.split(
    /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|https?:\/\/[^\s"'<>\\]+|\/api\/v1\/[^\s"'<>\\]+|\b(?:GET|POST|PUT|DELETE)\b)/g,
  );
  return (
    <div className="code-block">
      <div>
        {language}
        <CopyButton className="icon" label="复制代码" value={text} success="已复制" />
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
