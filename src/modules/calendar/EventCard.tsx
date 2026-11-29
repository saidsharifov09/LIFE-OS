// Карточки событий в стиле макета: светлая заливка цвета события, тонкая рамка, цветной текст,
// «пилюли» времени и кружки участников. Цвет передаётся через CSS-переменную --c (см. .ev-card в index.css).
import type { CSSProperties } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { MapPin, Repeat } from 'lucide-react';
import { db } from '@/db/db';
import type { CalendarEvent, Person } from '@/db/types';
import { alive } from '@/actions';
import { minToTime, timeToMin } from '@/lib/dates';
import { cx } from '@/lib/format';
import { eventPair } from '@/lib/categories';

export type PeopleMap = Map<string, Person>;

/** Все люди (живые) — для кружков участников */
export function usePeopleMap(): PeopleMap {
  const list = useLiveQuery(async () => (await db.people.toArray()).filter(alive), []) ?? [];
  return new Map(list.map((p) => [p.id, p]));
}

/** Переменные цвета события: --c (исходный цвет) и пара токенов фон/рамка/текст из tokens.css */
export const evVars = (color: string) => {
  const p = eventPair(color);
  return { '--c': color, '--ev-bg': `var(--ev-${p}-bg)`, '--ev-border': `var(--ev-${p}-border)`, '--ev-text': `var(--ev-${p}-text)` } as CSSProperties;
};

export function endTime(ev: Pick<CalendarEvent, 'start' | 'duration'>) {
  return ev.start ? minToTime(Math.min(24 * 60 - 1, timeToMin(ev.start) + ev.duration)) : '';
}

/** Инициалы: «Мама» → «М», «Али Каримов» → «АК» */
export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : parts[0]?.[0] ?? '?').toUpperCase();
}

/** Кружок человека: эмодзи или инициалы на его цвете */
export function Avatar({ person, size = 22, className }: { person: Person; size?: number; className?: string }) {
  return (
    <span
      title={person.name}
      className={cx('grid shrink-0 place-items-center rounded-full font-semibold text-slate-950 ring-2 ring-[rgb(var(--surface))]', className)}
      style={{ width: size, height: size, background: person.color, fontSize: Math.max(12, Math.round(size * (person.emoji ? 0.55 : 0.42))) }}
    >
      {person.emoji || initials(person.name)}
    </span>
  );
}

/** Ряд кружков участников (налезают друг на друга, «+N» в конце) */
export function Avatars({ ids, people, max = 5, size = 22 }: { ids?: string[]; people: PeopleMap; max?: number; size?: number }) {
  const list = (ids ?? []).map((id) => people.get(id)).filter((p): p is Person => !!p);
  if (!list.length) return null;
  return (
    <span className="flex items-center" aria-label={`Участники: ${list.map((p) => p.name).join(', ')}`}>
      {list.slice(0, max).map((p, i) => <Avatar key={p.id} person={p} size={size} className={i ? '-ml-1.5' : ''} />)}
      {list.length > max && (
        <span className="-ml-1.5 grid place-items-center rounded-full bg-[rgb(var(--surface))] text-[10px] font-semibold ring-1 ring-[rgb(var(--line)/0.15)]" style={{ width: size, height: size }}>
          +{list.length - max}
        </span>
      )}
    </span>
  );
}

/** «Пилюли» времени: начало и конец (или «Весь день») */
export function TimePills({ ev, className }: { ev: CalendarEvent; className?: string }) {
  return (
    <span className={cx('flex flex-wrap items-center gap-1', className)}>
      {ev.start ? (
        <>
          <span className="ev-pill">{ev.start}</span>
          <span className="ev-pill">{endTime(ev)}</span>
        </>
      ) : (
        <span className="ev-pill">Весь день</span>
      )}
      {ev.recurrence && <Repeat size={12} aria-label="Повторяется" className="ml-0.5" />}
    </span>
  );
}

/** Карточка события в списке дня (месяц, неделя на iPhone) */
export function EventRow({ ev, people }: { ev: CalendarEvent; people: PeopleMap }) {
  return (
    <span className="ev-card flex w-full flex-col gap-1.5 rounded-2xl px-3 py-2.5 text-left" style={evVars(ev.color)}>
      <span className="flex items-start gap-2">
        <span className="min-w-0 flex-1 text-[15px] font-semibold leading-snug">{ev.title}</span>
        <Avatars ids={ev.personIds} people={people} max={4} />
      </span>
      {ev.place && (
        <span className="ev-sub flex min-w-0 items-center gap-1 text-[12px]"><MapPin size={12} className="shrink-0" /><span className="truncate">{ev.place}</span></span>
      )}
      <TimePills ev={ev} />
    </span>
  );
}
