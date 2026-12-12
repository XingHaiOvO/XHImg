import { useEffect, useState } from 'react';
import type { ImageInfo } from '../../../packages/shared/src/index';

export function useImageSource(image: Partial<ImageInfo>, thumbnail = false) {
  const original =
    (thumbnail ? image.thumbnailUrl : image.url) ?? `${thumbnail ? '/t/' : '/i/'}${image.id}`;
  const expiresAt = thumbnail ? image.thumbnailUrlExpiresAt : image.urlExpiresAt;
  const logical = image.id
    ? `${thumbnail ? '/t/' : '/i/'}${image.id}`
    : ((thumbnail ? image.logicalThumbnailUrl : image.logicalUrl) ?? original);
  const direct =
    !!expiresAt ||
    (/^https?:/.test(original) && new URL(original).searchParams.has('X-Amz-Signature'));
  const [fallback, setFallback] = useState(false),
    [failed, setFailed] = useState(false),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    setFallback(false);
    setFailed(false);
    setRevision(0);
  }, [original, expiresAt]);
  useEffect(() => {
    if (!expiresAt) return;
    const remaining = expiresAt - Date.now();
    if (remaining <= 0) {
      setFallback(true);
      return;
    }
    const timer = setTimeout(() => setFallback(true), remaining);
    return () => clearTimeout(timer);
  }, [expiresAt]);
  const useLogical = fallback || (!!expiresAt && expiresAt <= Date.now());
  const source = useLogical ? logical : original;
  return {
    source:
      revision && (!direct || useLogical)
        ? source + (source.includes('?') ? '&' : '?') + 'previewRetry=' + revision
        : source,
    direct,
    failed,
    logical,
    useLogical,
    onError: () => {
      if (direct && !useLogical) setFallback(true);
      else setFailed(true);
    },
    retry: () => {
      setFailed(false);
      if (direct) setFallback(true);
      setRevision((value) => value + 1);
    },
  };
}

export function useThumbnailSource(image: Partial<ImageInfo>, retryUnavailable = true) {
  const link = useImageSource(image, true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const pending = !!image.thumbnailState && image.thumbnailState !== 'ready';
  useEffect(() => {
    setFailed(false);
    setAttempt(0);
    setLoaded(false);
  }, [image.thumbnailUrl, image.thumbnailState]);
  useEffect(() => {
    if (retryUnavailable && !link.direct && !loaded && (pending || failed) && attempt < 6) {
      const timer = setTimeout(() => {
        setFailed(false);
        setAttempt((n) => n + 1);
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [loaded, pending, failed, attempt, link.direct, retryUnavailable]);
  return {
    source:
      link.source +
      (!link.direct && attempt
        ? `${link.source.includes('?') ? '&' : '?'}previewRetry=${attempt}`
        : ''),
    unavailable: link.failed || (!link.direct && failed) || (pending && attempt === 0),
    failed: link.failed || (failed && attempt >= 6),
    canRetry: link.failed,
    retry: link.retry,
    onLoad: () => setLoaded(true),
    onError: () => {
      if (link.direct) link.onError();
      else setFailed(true);
    },
  };
}
