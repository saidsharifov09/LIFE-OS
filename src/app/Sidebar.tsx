// Содержимое боковой панели (как в макете): логотип, поиск, быстрая запись и помощник,
// группы «Навигация» и «Ещё» (сворачиваются), внизу — «Настройки», «Ночной режим», синхронизация.
// Одно и то же содержимое — в постоянной панели на ноутбуке и в выезжающей на телефоне.
import { useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronLeft, ChevronRight, Lock, Moon, Plus, Search, Sparkles, Sun } from 'lucide-react';
import { cx } from '@/lib/format';
import type { NavItem } from './nav';
import { useTheme } from './theme';
import { SyncBadge } from '@/modules/sync/SyncBadge';

function useGroupOpen(key: string) {
  const [open, setOpen] = useState(() => {
    try { return localStorage.getItem(`lifeos.nav.${key}`) !== '0'; } catch { return true; }
  });
  const toggle = () => setOpen((v) => {
    try { localStorage.setItem(`lifeos.nav.${key}`, v ? '0' : '1'); } catch { /* ignore */ }
    return !v;
  });
  return [open, toggle] as const;
}

export function Sidebar({ nav, inboxCount, onNavigate, onClose, onCapture, onAssistant, pin }: {
  nav: NavItem[];
  inboxCount: number;
  /** Вызывается после перехода (выезжающая панель закрывается) */
  onNavigate?: () => void;
  /** Кнопка «‹» — только у выезжающей панели */
  onClose?: () => void;
  onCapture: () => void;
  onAssistant: () => void;
  pin: { enabled: boolean; lock: () => void };
}) {
  const navigate = useNavigate();
  const theme = useTheme();
  const items = nav.filter((n) => n.sidebar);
  const main = items.filter((n) => n.group === 'main');
  const more = items.filter((n) => n.group === 'more' && n.path !== '/search');
  const bottom = items.filter((n) => n.group === 'bottom');
  const go = () => onNavigate?.();
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      {/* Логотип */}
      <div className="flex min-h-[var(--tap)] items-center gap-3 pl-1">
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-9 w-9 rounded-full" />
        <span className="flex-1 truncate text-[17px] font-semibold tracking-tight">Life OS</span>
        {pin.enabled && (
          <IconBtn label="Заблокировать (PIN)" onClick={pin.lock}><Lock size={18} /></IconBtn>
        )}
        {onClose && <IconBtn label="Закрыть меню" onClick={onClose}><ChevronLeft size={20} /></IconBtn>}
      </div>

      {/* Поиск */}
      <button type="button" className="search-pill focus-ring" onClick={() => { navigate('/search'); go(); }}>
        <Search size={18} className="shrink-0" />
        <span className="flex-1 text-left">Поиск…</span>
        <kbd className="kbd hidden lg:inline-grid">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
      </button>

      <div className="grid grid-cols-[1fr_auto] gap-2">
        <button type="button" onClick={() => { onCapture(); go(); }} className="search-pill focus-ring !pl-3 font-medium !text-[rgb(var(--fg))]">
          <Plus size={18} strokeWidth={2.4} className="shrink-0" />
          <span className="flex-1 truncate text-left">Быстрая запись</span>
          <kbd className="kbd hidden lg:inline-grid">N</kbd>
        </button>
        <button type="button" onClick={() => { onAssistant(); go(); }} aria-label="Помощник" title="Помощник (A)" className="search-pill focus-ring !w-[var(--tap)] !justify-center !p-0 !text-[rgb(var(--fg))]">
          <Sparkles size={18} />
        </button>
      </div>

      <nav aria-label="Разделы" className="nav-scroll no-scrollbar -mx-1 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-1 pb-3">
        <Group id="main" title="Навигация" items={main} inboxCount={inboxCount} onNavigate={go} />
        {more.length > 0 && <Group id="more" title="Ещё" items={more} inboxCount={inboxCount} onNavigate={go} />}
      </nav>

      {/* Низ панели */}
      <div className="flex flex-col gap-1">
        {bottom.map((n) => <Item key={n.path} item={n} onNavigate={go} />)}
        <button type="button" className="nav-item focus-ring" role="switch" aria-checked={theme.isDark} onClick={() => theme.setMode(theme.isDark ? 'light' : 'dark')}>
          {theme.isDark ? <Sun /> : <Moon />}
          <span className="flex-1 text-left">{theme.isDark ? 'Светлая тема' : 'Ночной режим'}</span>
        </button>
        <SyncBadge link className="ml-2 mt-1" />
      </div>
    </div>
  );
}

function Group({ id, title, items, inboxCount, onNavigate }: { id: string; title: string; items: NavItem[]; inboxCount: number; onNavigate: () => void }) {
  const [open, toggle] = useGroupOpen(id);
  return (
    <section>
      <button type="button" className="nav-group focus-ring" aria-expanded={open} onClick={toggle}>
        <span className="flex-1 text-left">{title}</span>
        <ChevronDown size={18} className={cx('text-muted transition-transform duration-[var(--dur-view)]', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="mt-1 flex flex-col gap-1">
          {items.map((n) => <Item key={n.path} item={n} badge={n.path === '/inbox' ? inboxCount : 0} onNavigate={onNavigate} />)}
        </div>
      )}
    </section>
  );
}

function Item({ item, badge, onNavigate }: { item: NavItem; badge?: number; onNavigate: () => void }) {
  const Icon = item.icon;
  return (
    <NavLink to={item.path} end={item.path === '/'} onClick={onNavigate} className="nav-item focus-ring">
      {({ isActive }) => (
        <>
          <Icon />
          <span className="min-w-0 flex-1 truncate">{item.label}</span>
          {!!badge && <span className="nav-badge" aria-label={`${badge} во «Входящих»`}>{badge}</span>}
          {isActive && <ChevronRight size={18} aria-hidden="true" />}
        </>
      )}
    </NavLink>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label}
      className="focus-ring grid h-[var(--tap)] w-[var(--tap)] shrink-0 place-items-center rounded-full text-muted hover:bg-[var(--ds-hover,rgb(var(--line)/0.06))] hover:text-fg">
      {children}
    </button>
  );
}
