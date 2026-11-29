// Справочники категорий. Иконки — имена из lucide-react (см. src/ui/Icon.tsx).

export interface CategoryDef {
  id: string;
  name: string;
  icon: string;
  color: string;
  /** Ключевые слова для ПОДСКАЗКИ категории по тексту */
  keywords?: RegExp;
}

/** Категории задач (цвет метки) */
export const TASK_CATEGORIES: CategoryDef[] = [
  { id: 'personal', name: 'Личное', icon: 'User', color: '#38bdf8' },
  { id: 'work', name: 'Работа', icon: 'Briefcase', color: '#a78bfa' },
  { id: 'home', name: 'Дом', icon: 'Home', color: '#2dd4bf' },
  { id: 'health', name: 'Здоровье', icon: 'HeartPulse', color: '#34d399' },
  { id: 'study', name: 'Учёба', icon: 'GraduationCap', color: '#fbbf24' },
  { id: 'money', name: 'Финансы', icon: 'Wallet', color: '#f472b6' },
];

export const EXPENSE_CATEGORIES: CategoryDef[] = [
  { id: 'food', name: 'Продукты', icon: 'ShoppingBasket', color: '#34d399', keywords: /(продукт|магазин|супермаркет|пятёрочк|пятерочк|магнит|овощ|фрукт|хлеб|молоко)/i },
  { id: 'cafe', name: 'Кафе', icon: 'Coffee', color: '#fbbf24', keywords: /(кофе|кафе|ресторан|обед|ужин|завтрак|доставк|пицц|шаурм|бургер|чай)/i },
  { id: 'transport', name: 'Транспорт', icon: 'Bus', color: '#38bdf8', keywords: /(такси|метро|автобус|бензин|топливо|парковк|проезд|поезд|самол[её]т|билет)/i },
  { id: 'home', name: 'Дом', icon: 'Home', color: '#2dd4bf', keywords: /(аренд|квартир|коммунал|свет|газ|вода за|ремонт|мебел)/i },
  { id: 'phone', name: 'Связь', icon: 'Smartphone', color: '#818cf8', keywords: /(связь|телефон|интернет|мобильн)/i },
  { id: 'health', name: 'Здоровье', icon: 'HeartPulse', color: '#f87171', keywords: /(аптек|лекарств|врач|анализ|стоматолог|клиник)/i },
  { id: 'clothes', name: 'Одежда', icon: 'Shirt', color: '#f472b6', keywords: /(одежд|обувь|кроссовк|куртк|футболк)/i },
  { id: 'fun', name: 'Развлечения', icon: 'Gamepad2', color: '#c084fc', keywords: /(кино|игр|концерт|развлеч|бар)/i },
  { id: 'gifts', name: 'Подарки', icon: 'Gift', color: '#fb7185', keywords: /(подар)/i },
  { id: 'subs', name: 'Подписки', icon: 'Repeat', color: '#22d3ee', keywords: /(подписк|netflix|spotify|youtube|яндекс плюс|icloud)/i },
  { id: 'edu', name: 'Образование', icon: 'GraduationCap', color: '#facc15', keywords: /(курс|книг|учёб|учеб|репетитор)/i },
  { id: 'other', name: 'Другое', icon: 'CircleDot', color: '#94a3b8' },
];

export const INCOME_CATEGORIES: CategoryDef[] = [
  { id: 'salary', name: 'Зарплата', icon: 'BadgeDollarSign', color: '#34d399', keywords: /(зарплат|аванс|оклад)/i },
  { id: 'side', name: 'Подработка', icon: 'Hammer', color: '#2dd4bf', keywords: /(подработ|фриланс|заказ)/i },
  { id: 'gift', name: 'Подарок', icon: 'Gift', color: '#fb7185', keywords: /(подар)/i },
  { id: 'other-in', name: 'Другое', icon: 'CircleDot', color: '#94a3b8' },
];

/** Подсказать категорию по тексту (пользователь может поменять) */
export function guessCategory(text: string, kind: 'expense' | 'income'): string {
  const list = kind === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  return (list.find((c) => c.keywords?.test(text)) ?? list[list.length - 1]).id;
}

export function findCategory(id: string | null | undefined, kind: 'expense' | 'income' | 'task' = 'expense'): CategoryDef | undefined {
  const list = kind === 'task' ? TASK_CATEGORIES : kind === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  return list.find((c) => c.id === id);
}

/** Палитра цветов для событий и меток */
export const PALETTE = ['#38bdf8', '#2dd4bf', '#34d399', '#a78bfa', '#f472b6', '#fbbf24', '#fb923c', '#94a3b8'];

/** Пары цветов событий (токены --ev-<key>-bg/-border/-text в src/styles/tokens.css, контраст ≥ 4.5:1) */
export type EventPair = 'blue' | 'teal' | 'green' | 'pink' | 'orange' | 'sky' | 'violet' | 'red';

/** Цвета событий календаря — с названиями (список «Цвет» в окне «Новое событие») */
export const EVENT_COLORS: { color: string; name: string; pair: EventPair }[] = [
  { color: '#3b82f6', name: 'Синий', pair: 'blue' },
  { color: '#14b8a6', name: 'Бирюза', pair: 'teal' },
  { color: '#22c55e', name: 'Зелёный', pair: 'green' },
  { color: '#ec4899', name: 'Розовый', pair: 'pink' },
  { color: '#f97316', name: 'Оранжевый', pair: 'orange' },
  { color: '#0ea5e9', name: 'Голубой', pair: 'sky' },
  { color: '#8b5cf6', name: 'Фиолетовый', pair: 'violet' },
  { color: '#ef4444', name: 'Красный', pair: 'red' },
];

function hue(hex: string): number {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!m) return 217;
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (!d) return 217; // серый — к синему
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

/** Пара токенов для любого цвета события: точное совпадение или ближайшая по оттенку (старые события, «свой» цвет) */
export function eventPair(color: string): EventPair {
  const exact = EVENT_COLORS.find((c) => c.color.toLowerCase() === color.toLowerCase());
  if (exact) return exact.pair;
  const h = hue(color);
  let best = EVENT_COLORS[0], dist = 999;
  for (const c of EVENT_COLORS) {
    const d = Math.min(Math.abs(h - hue(c.color)), 360 - Math.abs(h - hue(c.color)));
    if (d < dist) { dist = d; best = c; }
  }
  return best.pair;
}

/** Название цвета события (или «Свой цвет», если его нет в списке) */
export function eventColorName(color: string): string {
  return EVENT_COLORS.find((c) => c.color.toLowerCase() === color.toLowerCase())?.name ?? 'Свой цвет';
}

/** Стартовые разделы блокнота (с эмодзи) */
export const DEFAULT_NOTE_SECTIONS: { name: string; icon: string }[] = [
  { name: 'Для себя', icon: '🙂' }, { name: 'Идеи', icon: '💡' }, { name: 'Куда сходить', icon: '📍' },
  { name: 'Кому рассказать', icon: '💬' }, { name: 'Что купить', icon: '🛒' }, { name: 'Фильмы и сериалы', icon: '🎬' },
  { name: 'Книги', icon: '📚' }, { name: 'Интересные факты', icon: '🧠' }, { name: 'Важное', icon: '⭐' },
  { name: 'Мои проекты', icon: '🚀' }, { name: 'Разное', icon: '📝' },
];
