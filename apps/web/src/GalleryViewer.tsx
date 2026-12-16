import { useId, useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  ArrowUpRight,
  Copy,
  Info,
  X,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Play,
  ImageOff,
  LoaderCircle,
} from 'lucide-react';
import type { ImageInfo } from '../../../packages/shared/src/index';
import { useImageSource, useThumbnailSource } from './image-links';
import { absolute, bytes, copy, useNotice } from './api';
import { Button } from './components/ui';
import { animateEntrance } from './motion';

function VideoPreview({ source, image }: { source: string; image: Partial<ImageInfo> }) {
  const [failed, setFailed] = useState(false);
  if (failed)
    return (
      <div className="empty" role="alert">
        <p>视频加载失败</p>
        <Button variant="secondary" onClick={() => setFailed(false)}>
          重试播放
        </Button>
      </div>
    );
  return (
    <video
      src={source}
      poster={image.thumbnailState === 'ready' ? image.thumbnailUrl : undefined}
      controls
      playsInline
      preload="metadata"
      aria-label={image.name ?? '视频预览'}
      onError={() => setFailed(true)}
    />
  );
}

function MediaDetails({
  image,
  link,
  folder,
  actions,
  close,
}: {
  image: ImageInfo;
  link: ReturnType<typeof useImageSource>;
  folder?: string;
  actions?: React.ReactNode;
  close: () => void;
}) {
  const notice = useNotice();
  const video = image.format === 'mp4';
  const expired = !!image.urlExpiresAt && image.urlExpiresAt <= Date.now();
  return (
    <>
      <div className="viewer-panel-heading">
        <h4>{video ? '视频详情' : '图片详情'}</h4>
        <button aria-label="收起详情" onClick={close}>
          <X size={17} />
        </button>
      </div>
      <div className="viewer-panel-body" key={image.id}>
        <strong>{image.name}</strong>
        {image.description && <p>{image.description}</p>}
        {image.tags?.length > 0 && (
          <div className="tags">
            {image.tags.map((tag) => (
              <span key={tag}>{tag}</span>
            ))}
          </div>
        )}
        <dl className="image-facts">
          {folder && (
            <div>
              <dt>文件夹</dt>
              <dd>{folder}</dd>
            </div>
          )}
          {image.width > 0 && image.height > 0 && (
            <div>
              <dt>分辨率</dt>
              <dd>
                {image.width} × {image.height}
              </dd>
            </div>
          )}
          {image.format && (
            <div>
              <dt>格式</dt>
              <dd>{image.format.toUpperCase()}</dd>
            </div>
          )}
          {image.size != null && (
            <div>
              <dt>文件大小</dt>
              <dd>{bytes(image.size)}</dd>
            </div>
          )}
        </dl>
        <div className="button-row">
          <Button
            variant="secondary"
            disabled={expired}
            onClick={() =>
              void copy(absolute(image.url ?? `/i/${image.id}`))
                .then(() => notice(video ? '视频地址已复制' : '图片地址已复制'))
                .catch(() => notice('复制失败，请手动复制', true))
            }
          >
            <Copy size={15} />
            {link.direct ? '复制 S3 临时地址' : '复制直链'}
          </Button>
          {link.direct && (
            <Button
              variant="secondary"
              onClick={() =>
                void copy(absolute(link.logical))
                  .then(() => notice('站内地址已复制'))
                  .catch(() => notice('复制失败，请手动复制', true))
              }
            >
              复制站内地址
            </Button>
          )}
        </div>
        {link.direct && (
          <p className="muted">
            {expired
              ? 'S3 临时地址已过期，当前通过站内地址重新加载。'
              : 'S3 临时地址最长有效 5 分钟。'}{' '}
            长期引用请复制站内地址。
          </p>
        )}
        {actions}
      </div>
    </>
  );
}

function StripItem({
  image,
  active,
  select,
}: {
  image: ImageInfo;
  active: boolean;
  select: () => void;
}) {
  const thumbnail = useThumbnailSource(image);
  const ref = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const button = ref.current;
    if (active && button) {
      const strip = button.parentElement!;
      const observer = new ResizeObserver(() =>
        strip.scrollTo({
          left: button.offsetLeft + (button.offsetWidth - strip.clientWidth) / 2,
          behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        }),
      );
      observer.observe(strip);
      return () => observer.disconnect();
    }
  }, [active]);
  return (
    <button
      ref={ref}
      aria-label={`切换至 ${image.name}`}
      title={image.name}
      aria-current={active || undefined}
      onClick={select}
    >
      {thumbnail.unavailable ? (
        <ImageOff size={16} />
      ) : (
        <img
          src={thumbnail.source}
          alt=""
          draggable={false}
          onError={thumbnail.onError}
          onLoad={thumbnail.onLoad}
        />
      )}
      {image.format === 'mp4' && <Play size={14} />}
    </button>
  );
}

export type ViewerSelection = {
  items: ImageInfo[];
  initialIndex: number;
};

type ViewerProps = ViewerSelection & {
  folders?: { id: string; name: string }[];
  actions?: (image: ImageInfo) => React.ReactNode;
  close: () => void;
};

export function GalleryViewer(props: ViewerProps) {
  const [open, setOpen] = useState(true);
  const opener = useRef<HTMLElement | null>(null);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="viewer-backdrop" />
        <Dialog.Content
          className="viewer"
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => {
            opener.current =
              document.activeElement instanceof HTMLElement ? document.activeElement : null;
            event.preventDefault();
            (event.currentTarget as HTMLElement)
              .querySelector<HTMLButtonElement>('.viewer-close')
              ?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            opener.current?.focus({ preventScroll: true });
            props.close();
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <ViewerBody {...props} close={() => setOpen(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const minZoom = 0.2,
  maxZoom = 4;
type Point = { clientX: number; clientY: number };
function pinch(points: Map<number, Point>) {
  const [a, b] = points.values();
  return {
    distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
    clientX: (a.clientX + b.clientX) / 2,
    clientY: (a.clientY + b.clientY) / 2,
  };
}

function ViewerBody({ items, initialIndex, folders, close, actions }: ViewerProps) {
  const [index, setIndex] = useState(initialIndex);
  const notice = useNotice();
  const panelId = useId();
  const infoButton = useRef<HTMLButtonElement>(null);
  const [details, setDetails] = useState(!!actions && !!items[initialIndex].urlExpiresAt);
  const [percent, setPercent] = useState(100);
  const stage = useRef<HTMLDivElement>(null);
  const photo = useRef<HTMLImageElement>(null);
  const transform = useRef({ zoom: 1, x: 0, y: 0 });
  const pointers = useRef(new Map<number, Point>());
  const start = useRef<(Point & { blank: boolean }) | null>(null);
  const direction = useRef(0);
  const previousFrame = useRef<DOMRect | undefined>(undefined);
  const image = items[index];
  const video = image.format === 'mp4';
  const link = useImageSource(image);
  const thumbnail = useThumbnailSource(image);
  const folder = folders?.find((f) => f.id === image.folderId);
  const single = items.length === 1;

  function paint() {
    const area = stage.current,
      node = photo.current;
    if (!area || !node) return;
    const state = transform.current;
    const limitX = Math.max(0, (node.offsetWidth * state.zoom - area.clientWidth) / 2);
    const limitY = Math.max(0, (node.offsetHeight * state.zoom - area.clientHeight) / 2);
    state.x = Math.max(-limitX, Math.min(limitX, state.x));
    state.y = Math.max(-limitY, Math.min(limitY, state.y));
    node.style.transform = `translate(${state.x}px,${state.y}px) scale(${state.zoom})`;
  }

  function toggleDetails() {
    previousFrame.current = stage.current?.querySelector('.viewer-frame')?.getBoundingClientRect();
    setDetails(!details);
  }

  // The panel changes the space available for the photo. Ease from its previous on-screen position.
  useLayoutEffect(() => {
    const before = previousFrame.current;
    previousFrame.current = undefined;
    const area = stage.current;
    if (!area || !before) return;
    area.getAnimations().forEach((animation) => animation.cancel());
    const after = area.querySelector('.viewer-frame')?.getBoundingClientRect();
    if (!after?.width || !before.width) return;
    const x = before.left - after.left + (before.width - after.width) / 2;
    const y = before.top - after.top + (before.height - after.height) / 2;
    const animation = animateEntrance(
      area,
      [
        { transform: `translate(${x}px,${y}px) scale(${before.width / after.width})` },
        { transform: 'none' },
      ],
      260,
    );
    return () => animation?.cancel();
  }, [details]);

  function scale(value: number, point?: Point, duration = 0) {
    const node = photo.current,
      area = stage.current;
    if (!node || !area) return;
    const bounds = area.getBoundingClientRect();
    const x = point ? point.clientX - bounds.left - bounds.width / 2 : 0;
    const y = point ? point.clientY - bounds.top - bounds.height / 2 : 0;
    const prev = transform.current;
    const zoom = Math.max(minZoom, Math.min(maxZoom, Math.round(value * 100) / 100));
    const from = duration ? getComputedStyle(node).transform : '';
    node
      .getAnimations()
      .filter((a) => a.id === 'zoom')
      .forEach((a) => a.cancel());
    transform.current = {
      zoom,
      x: x - ((x - prev.x) * zoom) / prev.zoom,
      y: y - ((y - prev.y) * zoom) / prev.zoom,
    };
    paint();
    setPercent(Math.round(zoom * 100));
    if (from) {
      const animation = animateEntrance(
        node,
        [{ transform: from }, { transform: node.style.transform }],
        duration,
      );
      if (animation) animation.id = 'zoom';
    }
  }

  function select(next: number) {
    const target = (next + items.length) % items.length;
    if (target === index) return;
    const area = stage.current!,
      node = photo.current;
    area.querySelector('.outgoing')?.remove();
    direction.current = Math.sign(next - index);
    if (node?.naturalWidth && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const old = node.cloneNode() as HTMLImageElement;
      old.className = 'outgoing';
      old.alt = '';
      old.style.width = node.offsetWidth + 'px';
      old.style.height = node.offsetHeight + 'px';
      old.removeAttribute('data-loaded');
      area.append(old);
      const exit = animateEntrance(
        old,
        [
          { translate: node.style.translate || '0px', opacity: 1 },
          {
            translate: `${-direction.current * Math.min(90, area.clientWidth * 0.14)}px`,
            scale: 0.97,
            opacity: 0,
          },
        ],
        195,
      );
      if (exit)
        void exit.finished.then(
          () => old.remove(),
          () => old.remove(),
        );
      else old.remove();
    }
    pointers.current.clear();
    start.current = null;
    transform.current = { zoom: 1, x: 0, y: 0 };
    setPercent(100);
    setIndex(target);
  }

  useLayoutEffect(() => {
    const area = stage.current!;
    if (!direction.current) {
      const origin = document.activeElement?.closest('.image-thumb')?.getBoundingClientRect();
      if (!origin) return;
      const target = area.getBoundingClientRect();
      const x = origin.left + origin.width / 2 - target.left - target.width / 2;
      const y = origin.top + origin.height / 2 - target.top - target.height / 2;
      const zoom = Math.min(1, origin.width / target.width);
      const animation = animateEntrance(
        area,
        [{ transform: `translate(${x}px,${y}px) scale(${zoom})` }, { transform: 'none' }],
        340,
      );
      return () => animation?.cancel();
    }
    const media = area.querySelector<HTMLElement>('.viewer-frame');
    if (!media) return;
    const animation = animateEntrance(
      media,
      [
        {
          translate: `${direction.current * Math.min(110, area.clientWidth * 0.18)}px`,
          scale: 0.975,
          opacity: 0,
        },
        { translate: '0px', scale: 1, opacity: 1 },
      ],
      290,
    );
    return () => animation?.cancel();
  }, [index]);

  useEffect(() => {
    const area = stage.current!;
    const observer = new ResizeObserver(paint);
    observer.observe(area);
    const wheel = (event: WheelEvent) => {
      if (!photo.current) return;
      event.preventDefault();
      scale(transform.current.zoom - Math.sign(event.deltaY) * 0.15, event, 110);
    };
    area.addEventListener('wheel', wheel, { passive: false });
    return () => {
      observer.disconnect();
      area.removeEventListener('wheel', wheel);
    };
  }, []);

  function release() {
    const node = photo.current;
    if (!node?.style.translate) return;
    animateEntrance(node, [{ translate: node.style.translate }, { translate: '0px' }], 190);
    node.style.translate = '';
  }
  function down(e: React.PointerEvent) {
    if (!photo.current || e.button !== 0 || pointers.current.size >= 2) return;
    stage.current!.setPointerCapture(e.pointerId);
    photo.current
      .getAnimations()
      .filter((a) => a.id === 'zoom')
      .forEach((a) => a.cancel());
    photo.current.style.translate = '';
    pointers.current.set(e.pointerId, e);
    start.current =
      pointers.current.size === 1
        ? { clientX: e.clientX, clientY: e.clientY, blank: e.target === stage.current }
        : null;
  }
  function move(e: React.PointerEvent) {
    const points = pointers.current,
      prev = points.get(e.pointerId);
    if (!prev || !photo.current) return;
    const before = points.size === 2 ? pinch(points) : null;
    points.set(e.pointerId, e);
    const state = transform.current;
    if (before) {
      const after = pinch(points);
      if (before.distance) scale((state.zoom * after.distance) / before.distance, after);
    } else if (state.zoom > 1) {
      state.x += e.clientX - prev.clientX;
      state.y += e.clientY - prev.clientY;
      paint();
    } else if (
      start.current &&
      !single &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      const delta = (e.clientX - start.current.clientX) * 0.45;
      photo.current.style.translate = Math.max(-90, Math.min(90, delta)) + 'px';
    }
  }
  function up(e: React.PointerEvent) {
    const origin = start.current;
    if (!pointers.current.delete(e.pointerId) || !origin) return;
    start.current = null;
    const dx = e.clientX - origin.clientX,
      dy = e.clientY - origin.clientY;
    const zoom = transform.current.zoom;
    if (Math.hypot(dx, dy) < 6) {
      if (zoom <= 1 && origin.blank) close();
      else scale(zoom > 1 ? 1 : 2, e, 245);
    } else if (!single && zoom <= 1 && Math.abs(dx) > Math.max(44, Math.abs(dy) * 1.4)) {
      select(index - Math.sign(dx));
    }
    release();
  }
  useEffect(() => {
    const keydown = (e: KeyboardEvent) => {
      if (
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.target instanceof HTMLVideoElement ||
        stage.current?.closest('[aria-hidden="true"]')
      )
        return;
      if (e.key === 'ArrowLeft') select(index - 1);
      else if (e.key === 'ArrowRight') select(index + 1);
      else if (e.key === '+' || e.key === '=') scale(transform.current.zoom + 0.25, undefined, 210);
      else if (e.key === '-') scale(transform.current.zoom - 0.25, undefined, 210);
      else if (e.key === '0') scale(1, undefined, 210);
      else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', keydown);
    return () => document.removeEventListener('keydown', keydown);
  }, [index, items]);

  const poster = thumbnail.unavailable ? undefined : thumbnail.source;
  return (
    <>
      {poster && (
        <img
          key={image.id}
          className="viewer-ambient"
          alt=""
          src={poster}
          onLoad={thumbnail.onLoad}
          onError={thumbnail.onError}
        />
      )}
      <div className="viewer-details">
        <div className="viewer-heading" aria-live="polite">
          <Dialog.Title asChild>
            <h3 key={image.id} title={image.name}>
              {image.name || (video ? '视频预览' : '图片预览')}
            </h3>
          </Dialog.Title>
          <small className="viewer-meta">
            {[
              folder?.name,
              image.width && image.height ? `${image.width} × ${image.height}` : '',
              image.format?.toUpperCase(),
              image.size != null ? bytes(image.size) : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </small>
        </div>
        {!video && (
          <div className="viewer-zoom" role="group" aria-label="图片缩放">
            <button
              aria-label="缩小"
              title="缩小 (-)"
              disabled={percent <= 20}
              onClick={() => scale(transform.current.zoom - 0.25, undefined, 210)}
            >
              <Minus size={18} />
            </button>
            <button
              className="viewer-fit"
              aria-label="恢复适应窗口"
              title="恢复适应窗口 (0)"
              onClick={() => scale(1, undefined, 210)}
            >
              {percent}%
            </button>
            <button
              aria-label="放大"
              title="放大 (+)"
              disabled={percent >= 400}
              onClick={() => scale(transform.current.zoom + 0.25, undefined, 210)}
            >
              <Plus size={18} />
            </button>
          </div>
        )}
        <div className="viewer-tools">
          <button
            className="viewer-copy"
            aria-label={link.direct ? '快速复制站内链接' : '快速复制链接'}
            title={link.direct ? '复制站内地址' : '复制直链'}
            onClick={() =>
              void copy(absolute(link.direct ? link.logical : (image.url ?? link.logical)))
                .then(() => notice(link.direct ? '站内地址已复制' : '链接已复制'))
                .catch(() => notice('复制失败，请在详情中重试', true))
            }
          >
            <Copy size={17} />
          </button>
          <button
            ref={infoButton}
            className="viewer-info"
            aria-label="详情与复制链接"
            title="详情与复制链接"
            aria-controls={details ? panelId : undefined}
            aria-expanded={details}
            onClick={toggleDetails}
          >
            <Info size={18} />
          </button>
          <a
            className="viewer-open"
            href={link.source}
            target="_blank"
            rel="noreferrer"
            title={video ? '打开视频' : '打开原图'}
            aria-label={video ? '打开视频' : '打开原图'}
          >
            <span>{video ? '打开视频' : '打开原图'}</span>
            <ArrowUpRight size={18} />
          </a>
          <Dialog.Close className="viewer-close" aria-label="关闭" title="关闭 (Esc)">
            <X size={18} />
          </Dialog.Close>
        </div>
      </div>
      {details && (
        <aside id={panelId} className="viewer-panel" aria-label="媒体详情">
          <MediaDetails
            image={image}
            link={link}
            folder={folder?.name}
            actions={actions?.(image)}
            close={() => {
              toggleDetails();
              infoButton.current?.focus();
            }}
          />
        </aside>
      )}
      <button
        className="viewer-prev"
        hidden={single}
        aria-label="上一张"
        onClick={() => select(index - 1)}
      >
        <ChevronLeft />
      </button>
      <div
        ref={stage}
        className={`viewer-stage preview-image${percent > 100 ? ' enlarged' : ''}${video ? ' is-video' : ''}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={(e) => {
          pointers.current.delete(e.pointerId);
          start.current = null;
          release();
        }}
      >
        {video ? (
          <div className="viewer-frame" key={image.id}>
            <VideoPreview image={image} source={link.source} />
          </div>
        ) : link.failed ? (
          <div className="empty" role="alert">
            <ImageOff />
            <p>图片加载失败</p>
            <Button variant="secondary" onClick={link.retry}>
              重试图片
            </Button>
          </div>
        ) : (
          <div
            className="viewer-frame"
            key={image.id}
            style={
              {
                '--ratio': image.width && image.height ? image.width / image.height : 1,
              } as React.CSSProperties
            }
          >
            <span className="viewer-loading" role="status" aria-label="正在加载图片">
              <LoaderCircle className="spin" size={26} aria-hidden="true" />
            </span>
            <img
              ref={photo}
              className="viewer-photo"
              src={link.source}
              alt={image.name}
              draggable={false}
              onError={link.onError}
              onLoad={(e) => {
                const node = e.currentTarget;
                node.dataset.loaded = 'true';
                if (node.naturalHeight)
                  node.parentElement?.style.setProperty(
                    '--ratio',
                    String(node.naturalWidth / node.naturalHeight),
                  );
                paint();
              }}
            />
          </div>
        )}
      </div>
      <button
        className="viewer-next"
        hidden={single}
        aria-label="下一张"
        onClick={() => select(index + 1)}
      >
        <ChevronRight />
      </button>
      <div className="viewer-filmstrip" hidden={single}>
        <span className="viewer-position" aria-live="polite">
          {index + 1} / {items.length}
        </span>
        <nav className="viewer-strip" aria-label="切换图片">
          {!single &&
            items.map((item, i) => (
              <StripItem key={item.id} image={item} active={index === i} select={() => select(i)} />
            ))}
        </nav>
      </div>
    </>
  );
}
