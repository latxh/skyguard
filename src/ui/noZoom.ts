/**
 * iOS Safari ignores `user-scalable=no` and, on the page background, `touch-action` too: a quick
 * double tap still zooms in and two fingers still pinch. The game reads pointer events, so the
 * browser's own gestures can go entirely. Taps inside the `?debug` panel keep their clicks
 * (its buttons and selects rely on them). Returns a disposer.
 */
export function blockBrowserZoom(): () => void {
  const inPanel = (e: Event) => e.target instanceof Element && e.target.closest('.debug') !== null;
  // Cancelling touchend is what stops the double-tap zoom; it also drops the synthetic click,
  // which nothing outside the debug panel uses. Pointer events have already fired by now.
  const onTouchEnd = (e: TouchEvent) => {
    if (e.cancelable && !inPanel(e)) e.preventDefault();
  };
  // Two fingers: block the pinch (Safari's non-standard gesture events, plus multi-touch moves).
  const onTouchMove = (e: TouchEvent) => {
    if (e.cancelable && e.touches.length > 1) e.preventDefault();
  };
  const stop = (e: Event) => e.preventDefault();
  const opts = { passive: false } as const;
  document.addEventListener('touchend', onTouchEnd, opts);
  document.addEventListener('touchmove', onTouchMove, opts);
  document.addEventListener('dblclick', stop, opts);
  for (const g of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(g, stop, opts);
  }
  return () => {
    document.removeEventListener('touchend', onTouchEnd);
    document.removeEventListener('touchmove', onTouchMove);
    document.removeEventListener('dblclick', stop);
    for (const g of ['gesturestart', 'gesturechange', 'gestureend']) {
      document.removeEventListener(g, stop);
    }
  };
}
