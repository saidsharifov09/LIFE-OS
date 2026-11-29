// Выезжающая боковая панель на телефоне: открыть/закрыть, свайп от левого края и свайп панели влево.
// Свайп от края — только в приложении с экрана «Домой» (standalone): в Safari этот жест — «назад».
import { useCallback, useEffect, useRef, useState } from 'react';

const EDGE = 20;          // ширина зоны у левого края, px
const OPEN_SHARE = 0.4;   // доля ширины панели, после которой панель «доезжает»
const FLICK = 0.5;        // px/мс — быстрый взмах решает сразу

export function isStandalone() {
  return matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function useDrawer() {
  const [open, setOpen] = useState(false);
  /** Сдвиг во время жеста: сколько пикселей панели видно (null — жеста нет) */
  const [drag, setDrag] = useState<number | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const openRef = useRef(open);
  openRef.current = open;

  const width = () => panelRef.current?.offsetWidth || 300;

  useEffect(() => {
    let g: { x: number; y: number; t: number; from: 'edge' | 'panel'; axis: 'x' | 'y' | null; visible: number } | null = null;
    const edgeOn = isStandalone();

    const start = (e: TouchEvent) => {
      if (e.touches.length !== 1 || matchMedia('(min-width: 1024px)').matches) return;
      const t = e.touches[0];
      if (!openRef.current && edgeOn && t.clientX <= EDGE && !document.querySelector('[role="dialog"]:not([data-drawer])')) {
        g = { x: t.clientX, y: t.clientY, t: performance.now(), from: 'edge', axis: null, visible: 0 };
      } else if (openRef.current && panelRef.current?.contains(e.target as Node)) {
        g = { x: t.clientX, y: t.clientY, t: performance.now(), from: 'panel', axis: null, visible: width() };
      }
    };
    const move = (e: TouchEvent) => {
      if (!g) return;
      const t = e.touches[0];
      const dx = t.clientX - g.x, dy = t.clientY - g.y;
      if (!g.axis) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        g.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
        if (g.axis === 'y') { g = null; return; }
      }
      const w = width();
      g.visible = Math.max(0, Math.min(w, g.from === 'edge' ? dx : w + dx));
      setDrag(g.visible);
    };
    const end = () => {
      if (!g) return;
      const w = width();
      const dt = Math.max(1, performance.now() - g.t);
      const v = (g.from === 'edge' ? g.visible : g.visible - w) / dt;
      const shouldOpen = g.axis !== 'x' ? openRef.current
        : v > FLICK ? true : v < -FLICK ? false : g.visible > w * (g.from === 'edge' ? OPEN_SHARE : 1 - OPEN_SHARE);
      g = null;
      setDrag(null);
      setOpen(shouldOpen);
    };
    window.addEventListener('touchstart', start, { passive: true });
    window.addEventListener('touchmove', move, { passive: true });
    window.addEventListener('touchend', end);
    window.addEventListener('touchcancel', end);
    return () => {
      window.removeEventListener('touchstart', start);
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', end);
      window.removeEventListener('touchcancel', end);
    };
  }, []);

  // Открыта панель: Esc закрывает, Tab не уходит за панель, прокрутка страницы стоит; после закрытия фокус — назад
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => panelRef.current?.querySelector<HTMLElement>('[aria-current="page"], a, button')?.focus({ preventScroll: true }), 50);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); return; }
      if (e.key !== 'Tab' || !panelRef.current) return;
      const items = [...panelRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')].filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      before?.focus?.({ preventScroll: true });
    };
  }, [open]);

  const close = useCallback(() => setOpen(false), []);
  const show = useCallback(() => setOpen(true), []);
  return { open, drag, panelRef, show, close };
}
