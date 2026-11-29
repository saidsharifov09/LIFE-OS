// Список разделов приложения: маршрут, название, иконка, этап готовности.
import {
  Home, Inbox, CheckSquare, CalendarDays, Wallet, Target, HeartPulse, NotebookPen,
  Bookmark, Users, History, Search, Settings, Palette, SunMoon, type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  /** Номер этапа ROADMAP, на котором раздел будет готов */
  stage: number;
  /** Показывать в боковой панели */
  sidebar?: boolean;
  /** Группа в боковой панели: «Навигация», «Ещё» или низ панели */
  group?: 'main' | 'more' | 'bottom';
}

export const NAV: NavItem[] = [
  { path: '/', label: 'Мой день', icon: Home, stage: 1, sidebar: true, group: 'main' },
  { path: '/inbox', label: 'Входящие', icon: Inbox, stage: 1, sidebar: true, group: 'main' },
  { path: '/tasks', label: 'Задачи', icon: CheckSquare, stage: 1, sidebar: true, group: 'main' },
  { path: '/calendar', label: 'Календарь', icon: CalendarDays, stage: 2, sidebar: true, group: 'main' },
  { path: '/review', label: 'Обзор дня', icon: SunMoon, stage: 2, sidebar: true, group: 'main' },
  { path: '/finance', label: 'Финансы', icon: Wallet, stage: 3, sidebar: true, group: 'more' },
  { path: '/goals', label: 'Цели и привычки', icon: Target, stage: 5, sidebar: true, group: 'more' },
  { path: '/health', label: 'Здоровье', icon: HeartPulse, stage: 5, sidebar: true, group: 'more' },
  { path: '/notes', label: 'Блокнот', icon: NotebookPen, stage: 6, sidebar: true, group: 'more' },
  { path: '/later', label: 'Посмотреть позже', icon: Bookmark, stage: 6, sidebar: true, group: 'more' },
  { path: '/people', label: 'Люди', icon: Users, stage: 6, sidebar: true, group: 'more' },
  { path: '/log', label: 'История', icon: History, stage: 6, sidebar: true, group: 'more' },
  { path: '/search', label: 'Поиск', icon: Search, stage: 7, sidebar: true, group: 'more' },
  { path: '/settings', label: 'Настройки', icon: Settings, stage: 7, sidebar: true, group: 'bottom' },
  { path: '/design', label: 'Дизайн-система', icon: Palette, stage: 0 },
];

/** Нижняя панель на iPhone: День, Задачи, «+», Календарь и «☰ Всё» (открывает боковую панель) */
export const BOTTOM_TABS = ['/', '/tasks', '/calendar'];

/** Эти разделы нельзя скрыть: основа приложения и нижняя панель iPhone */
export const ALWAYS_VISIBLE = ['/', '/inbox', '/tasks', '/calendar', '/search', '/settings'];
/** Разделы, которые можно убрать из меню в «Настройки → Разделы» */
export const HIDEABLE = NAV.filter((n) => n.sidebar && !ALWAYS_VISIBLE.includes(n.path));
