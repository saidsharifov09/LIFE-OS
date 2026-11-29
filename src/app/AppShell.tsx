// Каркас: боковая панель (постоянная на ноутбуке, выезжающая на телефоне) и нижняя панель телефона с кнопкой захвата.
import { useEffect, type ReactNode } from 'react';
import { Sidebar } from './Sidebar';
import { useDrawer } from './useDrawer';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { m } from 'framer-motion';
import { useLiveQuery } from 'dexie-react-hooks';
import { Menu, Plus } from 'lucide-react';
import { db } from '@/db/db';
import { NAV, BOTTOM_TABS } from './nav';
import { useVisibleNav } from './useNav';
import { useCapture } from '@/modules/capture/CaptureSheet';
import { useAssistant } from '@/modules/assistant/AssistantSheet';
import { useReminders } from '@/modules/calendar/reminders';
import { usePushAutoSync } from '@/modules/notify/push';
import { usePinLock } from '@/modules/pin/PinLock';

function useInboxCount() {
  return useLiveQuery(async () => (await db.inbox.toArray()).filter((i) => !i.deletedAt && !i.processed).length, [], 0)
    ?? 0;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { open } = useCapture();
  const assistant = useAssistant();
  const inboxCount = useInboxCount();
  const location = useLocation();
  const navigate = useNavigate();
  const nav = useVisibleNav();
  const pin = usePinLock();
  const drawer = useDrawer();
  const drawerClose = drawer.close;
  // Переход в другой раздел — панель закрывается
  useEffect(() => { drawerClose(); }, [location.pathname, drawerClose]);
  useReminders();
  usePushAutoSync();

  // Поиск с клавиатуры ноутбука: «/» (если курсор не в поле) или Ctrl+K / ⌘K — откуда угодно
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const inField = (e.target as HTMLElement).closest('input, textarea, [contenteditable]');
      const ctrlK = (e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'л');
      if (ctrlK || (!inField && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === '/' || e.key === '.'))) {
        if (document.querySelector('[role="dialog"]')) return; // открыта шторка — не мешаем
        e.preventDefault();
        navigate('/search');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  return (
    <div className="min-h-full">
      <div className="app-bg"><i /></div>

      {/* Боковая панель — постоянная на ноутбуке (≥1024 px) */}
      <aside className="sidebar fixed inset-y-0 left-0 z-30 hidden lg:flex lg:flex-col" aria-label="Боковая панель">
        <Sidebar nav={nav} inboxCount={inboxCount} pin={pin} onCapture={() => open()} onAssistant={() => assistant.open()} />
      </aside>

      {/* Выезжающая панель — телефон: кнопка «☰ Всё» внизу и свайп от левого края (с экрана «Домой») */}
      <div className="lg:hidden">
        <div
          className="drawer-scrim fixed inset-0 z-40"
          style={{ opacity: drawer.drag !== null ? drawer.drag / 320 : drawer.open ? 1 : 0, pointerEvents: drawer.open ? 'auto' : 'none' }}
          onClick={drawer.close}
          aria-hidden="true"
        />
        <div
          ref={drawer.panelRef}
          role="dialog"
          aria-modal="true"
          aria-label="Все разделы"
          data-drawer=""
          tabIndex={-1}
          data-dragging={drawer.drag !== null ? '' : undefined}
          data-open={drawer.open || drawer.drag !== null ? '' : undefined}
          className="sidebar sidebar-drawer fixed inset-y-0 left-0 z-50 flex flex-col outline-none"
          style={{ transform: drawer.drag !== null ? `translateX(calc(${drawer.drag}px - 100%))` : drawer.open ? 'translateX(0)' : 'translateX(-100%)' }}
        >
          <Sidebar nav={nav} inboxCount={inboxCount} pin={pin} onNavigate={drawer.close} onClose={drawer.close} onCapture={() => open()} onAssistant={() => assistant.open()} />
        </div>
      </div>

      {/* Контент */}
      <main className="pt-safe px-safe lg:pl-[var(--sidebar-w)]">
        <m.div
          key={location.pathname.split('/')[1]}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="pb-tabbar mx-auto max-w-6xl px-4 pt-3 sm:px-6 lg:px-8 lg:pt-6"
        >
          {children}
        </m.div>
      </main>

      {/* Помощник на телефоне — в «☰ Всё» (кнопка ✨ рядом с «Быстрой записью») и в окне быстрой записи «Помощнику»:
          плавающая кнопка закрывала содержимое карточек */}

      {/* Нижняя панель (телефон): День, Задачи, «+», Календарь, «☰ Всё» */}
      <nav className="tabbar fixed inset-x-0 bottom-0 z-30 lg:hidden" aria-label="Нижняя панель">
        <div className="tabbar-row mx-auto flex max-w-md items-center justify-around">
          {BOTTOM_TABS.slice(0, 2).map((p) => <BottomTab key={p} path={p} />)}
          <button
            onClick={() => open()}
            aria-label="Быстрая запись"
            className="fab grad-accent focus-ring -mt-6 grid place-items-center text-slate-950 shadow-xl transition active:scale-90"
          >
            <Plus size={28} strokeWidth={2.4} />
          </button>
          <BottomTab path={BOTTOM_TABS[2]} />
          <button type="button" onClick={drawer.show} aria-expanded={drawer.open} aria-label={`Все разделы${inboxCount ? `, во «Входящих» ${inboxCount}` : ''}`} className="tab focus-ring relative">
            <Menu size={24} strokeWidth={1.9} />
            Всё
            {!!inboxCount && <span className="tab-count" aria-hidden="true">{inboxCount > 99 ? '99+' : inboxCount}</span>}
          </button>
        </div>
      </nav>
    </div>
  );
}

function BottomTab({ path }: { path: string }) {
  const item = NAV.find((n) => n.path === path)!;
  const Icon = item.icon;
  return (
    <NavLink to={path} end={path === '/'} className="tab focus-ring">
      {({ isActive }) => (
        <>
          <Icon size={24} strokeWidth={isActive ? 2.3 : 1.9} />
          {path === '/' ? 'День' : item.label}
        </>
      )}
    </NavLink>
  );
}
