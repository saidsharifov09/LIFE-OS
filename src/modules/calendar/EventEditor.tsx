// Редактор события календаря — окно «Новое событие» по макету: название, цвет списком (с названиями),
// место (ссылка в Карты), дата и время, участники из «Людей», заметки, чёрная кнопка «Добавить событие».
// Повтор, напоминание и «весь день» — в блоке «Ещё».
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarClock, Check, ChevronDown, Clock, ExternalLink, Link2, MapPin, Search, Trash2, Users } from 'lucide-react';
import type { CalendarEvent, DateStr, Recurrence } from '@/db/types';
import { addEvent, alive, deleteEvent, skipOccurrence, updateEvent } from '@/actions';
import { db } from '@/db/db';
import { fmtRelative, today } from '@/lib/dates';
import { EVENT_COLORS, eventColorName } from '@/lib/categories';
import { cx } from '@/lib/format';
import { normalize } from '@/lib/search';
import { Button, Chip, Input, Label, Switch, Textarea } from '@/ui/primitives';
import { Sheet, useToast } from '@/ui/overlay';
import { RecurrencePicker } from '@/ui/RecurrencePicker';
import { IcsButton } from '@/ui/IcsButton';
import { Avatar } from './EventCard';

interface Draft {
  title: string; date: DateStr; allDay: boolean; start: string; duration: number;
  color: string; recurrence: Recurrence | null; notes: string; remind: number;
  place: string; personIds: string[];
}

/** Ссылка на место в Картах (на iPhone откроются Apple Maps, на ноутбуке — сайт карт) */
export function mapsUrl(place: string) {
  return `https://maps.apple.com/?q=${encodeURIComponent(place.trim())}`;
}

/** Поле-«пилюля» с иконкой слева (как в макете) */
function IconField({ icon, children, className }: { icon: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cx('relative', className)}>
      <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted">{icon}</span>
      {children}
    </div>
  );
}

const DURATIONS = [15, 30, 45, 60, 90, 120, 180];
const REMINDS = [{ v: -1, l: 'Нет' }, { v: 0, l: 'В момент' }, { v: 5, l: '5 мин' }, { v: 15, l: '15 мин' }, { v: 30, l: '30 мин' }, { v: 60, l: '1 час' }, { v: 120, l: '2 часа' }];

export function EventEditor({ event, occurrenceDate, open, onClose, defaults }: {
  event?: CalendarEvent | null;
  /** Дата конкретного вхождения повторяющегося события */
  occurrenceDate?: DateStr;
  open: boolean;
  onClose: () => void;
  defaults?: { date?: DateStr; start?: string };
}) {
  const toast = useToast();
  const [d, setD] = useState<Draft | null>(null);
  const [taskTitle, setTaskTitle] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const [more, setMore] = useState(false);
  const [pick, setPick] = useState(false);
  const [q, setQ] = useState('');
  const people = useLiveQuery(async () => (await db.people.toArray()).filter(alive).sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite) || a.name.localeCompare(b.name, 'ru')), []) ?? [];

  useEffect(() => {
    if (!open) return;
    setConfirmDel(false);
    setPick(false);
    setQ('');
    setMore(!!event && (!event.start || !!event.recurrence));
    setD(event ? {
      title: event.title, date: event.date, allDay: !event.start, start: event.start ?? '10:00', duration: event.duration || 60,
      color: event.color, recurrence: event.recurrence ?? null, notes: event.notes ?? '', remind: event.remind?.[0] ?? -1,
      place: event.place ?? '', personIds: event.personIds ?? [],
    } : {
      title: '', date: defaults?.date ?? today(), allDay: false, start: defaults?.start ?? '10:00', duration: 60,
      color: EVENT_COLORS[0].color, recurrence: null, notes: '', remind: 15, place: '', personIds: [],
    });
    setTaskTitle(null);
    if (event?.taskId) db.tasks.get(event.taskId).then((t) => setTaskTitle(t && !t.deletedAt ? t.title : null));
  }, [open, event, defaults?.date, defaults?.start]);

  if (!d) return null;
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => (x ? { ...x, [k]: v } : x));

  const save = async () => {
    if (!d.title.trim()) { toast.show('Введите название', { tone: 'error' }); return; }
    const data = {
      title: d.title.trim(), date: d.date, start: d.allDay ? null : d.start, duration: d.allDay ? 0 : d.duration,
      color: d.color, recurrence: d.recurrence, notes: d.notes, remind: d.remind >= 0 ? [d.remind] : [],
      place: d.place.trim() || undefined, personIds: d.personIds.length ? d.personIds : undefined,
    };
    if (event) await updateEvent(event.id, data);
    else await addEvent(data);
    toast.show(event ? 'Сохранено' : 'Событие добавлено ✓', { undo: true });
    onClose();
  };

  const togglePerson = (id: string) => set('personIds', d.personIds.includes(id) ? d.personIds.filter((x) => x !== id) : [...d.personIds, id]);
  const chosen = d.personIds.map((id) => people.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => !!p);
  const found = q.trim() ? people.filter((p) => normalize(p.name).includes(normalize(q))) : people;
  const colors = EVENT_COLORS.some((c) => c.color.toLowerCase() === d.color.toLowerCase()) ? EVENT_COLORS : [...EVENT_COLORS, { color: d.color, name: 'Свой цвет' }];

  const remove = async (onlyThis: boolean) => {
    if (!event) return;
    if (onlyThis && occurrenceDate) await skipOccurrence(event.id, occurrenceDate);
    else await deleteEvent(event.id);
    toast.show('Событие удалено', { undo: true });
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={event ? 'Событие' : 'Новое событие'}
      footer={
        confirmDel && event?.recurrence ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="danger" className="flex-1" onClick={() => remove(true)}>Только {occurrenceDate ? fmtRelative(occurrenceDate).toLowerCase() : 'это'}</Button>
            <Button variant="danger" className="flex-1" onClick={() => remove(false)}>Всю серию</Button>
            <Button variant="soft" onClick={() => setConfirmDel(false)}>Отмена</Button>
          </div>
        ) : (
          <div className="flex gap-2">
            {event && (
              <Button variant="danger" size="icon" className="btn-pill !h-14 !w-14" aria-label="Удалить событие" onClick={() => (event.recurrence ? setConfirmDel(true) : remove(false))}>
                <Trash2 size={18} />
              </Button>
            )}
            <Button variant="primary" size="lg" className="btn-pill flex-1" onClick={save}>{event ? 'Сохранить' : 'Добавить событие'}</Button>
          </div>
        )
      }
    >
      <div className="space-y-3">
        <Input autoFocus={!event} value={d.title} onChange={(e) => set('title', e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} placeholder="Название события" aria-label="Название события" className="h-14 text-[16px] font-medium" />
        {taskTitle && (
          <p className="flex items-center gap-2 px-1 text-sm text-muted"><Link2 size={14} /> Связано с задачей «{taskTitle}»</p>
        )}

        {/* Цвет — список с названиями (на iPhone — колесо выбора) */}
        <div className="relative">
          <span className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 rounded-full ring-4 ring-[rgb(var(--line)/0.06)]" style={{ background: d.color }} />
          <select value={d.color} onChange={(e) => set('color', e.target.value)} aria-label={`Цвет: ${eventColorName(d.color)}`} className="field h-14 w-full appearance-none !pl-12 !pr-11 text-[16px]">
            {colors.map((c) => <option key={c.color} value={c.color}>{c.name}</option>)}
          </select>
          <ChevronDown size={20} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-muted" />
        </div>

        {/* Место */}
        <IconField icon={<MapPin size={20} />}>
          <Input value={d.place} onChange={(e) => set('place', e.target.value)} placeholder="Добавить место" aria-label="Место" className="h-14 !pl-12 text-[16px]" />
        </IconField>
        {d.place.trim() && (
          <a href={mapsUrl(d.place)} target="_blank" rel="noreferrer" className="focus-ring -mt-1 inline-flex items-center gap-1.5 rounded-lg px-2 text-sm text-blue-700 dark:text-blue-400">
            <ExternalLink size={14} /> Открыть в Картах
          </a>
        )}

        {/* Дата и время */}
        <div className="grid grid-cols-2 gap-2">
          <IconField icon={<CalendarClock size={20} />}>
            <Input type="date" aria-label="Дата" value={d.date} onChange={(e) => e.target.value && set('date', e.target.value)} className="h-14 w-full !pl-12 text-[15px]" />
          </IconField>
          <IconField icon={<Clock size={20} />}>
            <Input type="time" aria-label="Время начала" value={d.allDay ? '' : d.start} disabled={d.allDay} placeholder="Весь день" onChange={(e) => e.target.value && set('start', e.target.value)} className="h-14 w-full !pl-12 text-[15px]" />
          </IconField>
        </div>
        {!d.allDay && (
          <div>
            <Label className="px-1">Длительность</Label>
            <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              {DURATIONS.map((m) => (
                <Chip key={m} active={d.duration === m} onClick={() => set('duration', m)}>{m < 60 ? `${m} мин` : `${m / 60} ч`}</Chip>
              ))}
            </div>
          </div>
        )}

        {/* Участники — из раздела «Люди» */}
        <div className="field !h-auto !rounded-[1.75rem] !p-0">
          <button type="button" onClick={() => setPick((v) => !v)} aria-expanded={pick} className="focus-ring flex min-h-14 w-full items-center gap-3 rounded-[1.75rem] px-4 text-left">
            <Users size={20} className="shrink-0 text-muted" />
            {chosen.length ? (
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <span className="flex">{chosen.slice(0, 6).map((p, i) => <Avatar key={p.id} person={p} size={26} className={i ? '-ml-2' : ''} />)}</span>
                <span className="truncate text-[15px]">{chosen.map((p) => p.name).join(', ')}</span>
              </span>
            ) : (
              <span className="flex-1 text-[16px] text-muted">Добавить участников</span>
            )}
            <ChevronDown size={20} className={cx('shrink-0 text-muted transition', pick && 'rotate-180')} />
          </button>
          {pick && (
            <div className="hairline border-t p-3">
              {people.length === 0 ? (
                <p className="px-1 text-sm text-muted">Пока никого нет. Добавьте близких в разделе <Link to="/people" className="text-blue-700 underline dark:text-blue-400">«Люди»</Link>.</p>
              ) : (
                <>
                  {people.length > 6 && (
                    <IconField icon={<Search size={16} />} className="mb-2">
                      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Найти человека" aria-label="Найти человека" className="h-10 !pl-10 text-[15px]" />
                    </IconField>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {found.map((p) => {
                      const on = d.personIds.includes(p.id);
                      return (
                        <button key={p.id} type="button" aria-pressed={on} onClick={() => togglePerson(p.id)}
                          className={cx('focus-ring inline-flex h-9 items-center gap-2 rounded-full pl-1 pr-3 text-[14px] font-medium transition',
                            on ? 'bg-[rgb(var(--fg))] text-[rgb(var(--surface))]' : 'bg-[rgb(var(--line)/0.06)] hover:bg-[rgb(var(--line)/0.1)]')}>
                          <Avatar person={p} size={28} />
                          {p.name}
                          {on && <Check size={14} />}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <Textarea value={d.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Добавить заметки" aria-label="Заметки" className="min-h-[120px] !px-5 !py-4 text-[16px]" />

        {/* Ещё: весь день, повтор, напоминание */}
        <button type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} className="focus-ring flex w-full items-center gap-2 rounded-xl px-1 py-1 text-sm font-medium text-muted hover:text-fg">
          <ChevronDown size={16} className={cx('transition', more && 'rotate-180')} />
          Ещё: весь день, повтор, напоминание
        </button>
        {more && (
          <div className="space-y-4 px-1">
            <div className="flex items-center justify-between">
              <span className="font-medium">Весь день</span>
              <Switch checked={d.allDay} onChange={(v) => set('allDay', v)} label="Весь день" />
            </div>
            <RecurrencePicker value={d.recurrence} onChange={(r) => set('recurrence', r)} date={d.date} />
            <div>
              <Label>Напомнить</Label>
              <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                {REMINDS.map((r) => <Chip key={r.v} active={d.remind === r.v} onClick={() => set('remind', r.v)}>{r.l}</Chip>)}
              </div>
            </div>
          </div>
        )}
        {event && (
          <IcsButton
            defaultAlarms={d.allDay ? undefined : [d.remind >= 0 ? -d.remind : -15]}
            item={() => ({
              uid: `event-${event.id}`, title: d.title.trim() || event.title, description: d.notes || undefined, location: d.place.trim() || undefined,
              date: d.date, start: d.allDay ? null : d.start, duration: d.duration, recurrence: d.recurrence, exdates: event.exdates,
            })}
          />
        )}
      </div>
    </Sheet>
  );
}
