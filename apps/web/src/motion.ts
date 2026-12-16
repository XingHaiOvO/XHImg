import { useCallback, useLayoutEffect, useRef } from 'react';

export function animateEntrance(
  element: HTMLElement,
  keyframes: Keyframe[],
  duration: number,
  delay = 0,
  pseudoElement?: string,
) {
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  if (preference.matches || typeof element.animate !== 'function') return;
  const animation = element.animate(keyframes, {
    duration,
    delay,
    pseudoElement,
    fill: 'backwards',
    easing: getComputedStyle(element).getPropertyValue('--ease').trim() || 'ease-out',
  });
  const reduce = () => {
    if (preference.matches) animation.finish();
  };
  preference.addEventListener('change', reduce);
  const cleanup = () => preference.removeEventListener('change', reduce);
  void animation.finished.then(cleanup, cleanup);
  return animation;
}

// Move only the highlight. Labels, focus rings and pointer targets stay in place.
export function useActiveMarker() {
  const previous = useRef<HTMLButtonElement | null>(null);
  const running = useRef<Animation | undefined>(undefined);
  return useCallback((button: HTMLButtonElement | null) => {
    running.current?.cancel();
    if (!button) return;
    const from = previous.current;
    previous.current = button;
    if (!from || from === button || from.parentElement !== button.parentElement) return;
    const a = from.getBoundingClientRect(),
      b = button.getBoundingClientRect();
    if (!a.width || !b.width || Math.abs(a.top - b.top) > 2) return;
    const x = a.left - b.left + (a.width - b.width) / 2;
    running.current = animateEntrance(
      button,
      [{ transform: `translateX(${x}px) scaleX(${a.width / b.width})` }, { transform: 'none' }],
      260,
      0,
      '::before',
    );
  }, []);
}

export function useRouteEntrance<T extends HTMLElement>(pathname: string) {
  const content = useRef<T>(null);
  const previousPath = useRef(pathname);
  useLayoutEffect(() => {
    const changed = previousPath.current !== pathname;
    previousPath.current = pathname;
    if (!changed || !content.current) return;
    const animation = animateEntrance(
      content.current,
      [
        { opacity: 0.55, transform: 'translateY(9px)' },
        { opacity: 1, transform: 'none' },
      ],
      230,
    );
    return () => animation?.cancel();
  }, [pathname]);
  return content;
}
