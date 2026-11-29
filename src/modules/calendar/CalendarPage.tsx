// Собственный календарь: день, 3 дня, неделя, месяц, год. События с длительностью, повторами, цветами,
// местом и участниками; связь с задачами. Оформление — по макету (Этап 12, блок 2): карточка с шапкой
// («Ноябрь 2026», переключатель видов, «Сегодня», чёрная «Добавить событие») и сетка по часам с пастельными карточками.
// Телефон: по умолчанию «3 дня», переключатель «День / 3 дня / Неделя», «Месяц» и «Год» — в меню заголовка.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AnimatePresence } from 'framer-motion';
import { ChevronDown, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { db } from '@/db/db';
import type { DateStr, Task } from '@/db/types';
import { alive, eventsInRange, moveEvent, moveTask, sortTasks, type Occurrence } from '@/actions';
import {
  addDays, addMonths, endOfMonth, fmtDayLong, fmtRelative, fromDateStr, MONTHS_NOM, startOfMonth,
  startOfWeek, today, WEEKDAYS_SHORT, MONTHS_GEN,
} from '@/lib/dates';
import { cx } from '@/lib/format';
import { Button, Card, Empty, Segmented } from '@/ui/primitives';
import { TaskItem } from '@/modules/tasks/TaskItem';
import { TaskEditor } from '@/modules/tasks/TaskEditor';
import { EventEditor } from './EventEditor';
import { useOpenParam } from '@/app/useOpenParam';
import { TimeGrid } from './TimeGrid';
import { EventRow, evVars, usePeopleMap, type PeopleMap } from './EventCard';
import { useTouchDrag } from '@/ui/touchDrag';
import { useToast } from '@/ui/overlay';

type View = 'day' | '3day' | 'week' | 'month' | 'year';
const VIEWS: View[] = ['day', '3day', 'week', 'month', 'year'];
const GRID: Partial<Record<View, { visible: number; step: number; move: number }>> = {
  day: { visible: 1, step: 1, move: 1 },
  '3day': { visible: 3, step: 1, move: 3 },
  week: { visible: 7, step: 7, move: 7 },
};
const LABEL: Record<View, string> = { day: 'День', '3day': '3 дня', week: 'Неделя', month: 'Месяц', year: 'Год' };

function useIsPhone() {
  const q = '(max-width: 639px)';
  const [phone, setPhone] = useState(() => matchMedia(q).matches);
  useEffect(() => {
    const mq = matchMedia(q);
    const fn = () => setPhone(mq.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);
  return phone;
}

/** Вид запоминается отдельно для телефона и для широкого экрана; на телефоне по умолчанию «3 дня» */
function readView(phone: boolean): View {
  try {
    const v = localStorage.getItem(phone ? 'lifeos.calView.phone' : 'lifeos.calView') as View;
    if (VIEWS.includes(v)) return v;
  } catch { /* ignore */ }
  return phone ? '3day' : 'week';
}

export default function CalendarPage() {
  const phone = useIsPhone();
  const [view, setView] = useState<View>(() => readView(matchMedia('(max-width: 639px)').matches));
  const [cursor, setCursor] = useState<DateStr>(today());
  const [openOcc, setOpenOcc] = useState<Occurrence | null>(null);
  const [creating, setCreating] = useState<{ date: DateStr; start?: string } | null>(null);
  const [task, setTask] = useState<Task | null>(null);
  const [menu, setMenu] = useState(false);
  const people = usePeopleMap();
  useEffect(() => { setView(readView(phone)); }, [phone]);

  const grid = GRID[view];
  const gridStart = view === 'week' ? startOfWeek(cursor) : cursor;
  const range = useMemo((): [DateStr, DateStr] => {
    if (grid) return [gridStart, addDays(gridStart, grid.visible - 1)];
    if (view === 'year') return [`${cursor.slice(0, 4)}-01-01`, `${cursor.slice(0, 4)}-12-31`];
    return [startOfWeek(startOfMonth(cursor)), addDays(startOfWeek(endOfMonth(cursor)), 6)];
  }, [view, cursor]); // eslint-disable-line react-hooks/exhaustive-deps

  // Для месяца и года — свои данные (сетка по часам загружает их сама)
  const occ = useLiveQuery(() => (grid ? Promise.resolve([] as Occurrence[]) : eventsInRange(range[0], range[1])), [range[0], range[1], !!grid]) ?? [];
  const tasks = useLiveQuery(async () => (grid ? [] : (await db.tasks.toArray()).filter((t) => alive(t) && t.date && t.date >= range[0] && t.date <= range[1]).sort(sortTasks)), [range[0], range[1], !!grid]) ?? [];

  // Переход из поиска: ?date=YYYY-MM-DD&open=<событие> — показать день и открыть событие
  useOpenParam('date', (d, params) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
    setCursor(d);
    setView('day');
    const id = params.get('open');
    if (id) eventsInRange(d, d).then((list) => { const o = list.find((x) => x.event.id === id); if (o) setOpenOcc(o); });
  }, ['open']);

  const setViewSaved = (v: View) => {
    setView(v); setMenu(false);
    try { localStorage.setItem(phone ? 'lifeos.calView.phone' : 'lifeos.calView', v); } catch { /* ignore */ }
  };
  const step = (dir: number) => setCursor((c) => (
    grid ? addDays(view === 'week' ? startOfWeek(c) : c, grid.move * dir) : addMonths(c, view === 'year' ? 12 * dir : dir)
  ));

  const c = fromDateStr(grid ? range[0] : cursor);
  const title = view === 'year' ? String(c.getFullYear()) : `${MONTHS_NOM[c.getMonth()]} ${c.getFullYear()}`;
  const near = ['Сегодня', 'Завтра', 'Вчера'].includes(fmtRelative(cursor));
  const subtitle = view === 'day' ? (near ? `${fmtRelative(cursor)} · ${fmtDayLong(cursor)}` : fmtDayLong(cursor))
    : grid ? weekTitle(range[0], range[1]) : null;
  const openDay = (d: DateStr) => { setCursor(d); setViewSaved('day'); };
  const phoneViews: View[] = ['day', '3day', 'week'];

  const prevBtn = <Button size="icon" variant="ghost" className="btn-pill shrink-0" aria-label="Назад" onClick={() => step(-1)}><ChevronLeft size={20} /></Button>;
  const nextBtn = <Button size="icon" variant="ghost" className="btn-pill shrink-0" aria-label="Вперёд" onClick={() => step(1)}><ChevronRight size={20} /></Button>;
  const switcher = (
    <Segmented<View>
      value={view}
      onChange={setViewSaved}
      className="seg-pill w-full md:max-w-[26rem] md:flex-1"
      // Телефон: «Месяц»/«Год» выбираются в меню заголовка; пока открыт один из них — он виден в переключателе как активный
      options={(phone ? (grid ? phoneViews : [...phoneViews, view]) : VIEWS).map((v) => ({ value: v, label: LABEL[v] }))}
    />
  );
  const todayBtn = <Button variant="glass" className={cx('btn-pill shrink-0', phone && '!px-3.5')} onClick={() => setCursor(today())}>Сегодня</Button>;

  const titleBlock = (
    <div className="relative min-w-0 flex-1">
      {phone ? (
        <button type="button" onClick={() => setMenu((v) => !v)} aria-expanded={menu} aria-haspopup="menu"
          className="focus-ring -ml-1.5 flex min-h-[var(--tap)] max-w-full items-center gap-0.5 rounded-full px-1.5 text-left">
          <h1 className="cal-title truncate">{title}</h1>
          <ChevronDown size={20} className={cx('shrink-0 text-muted transition-transform', menu && 'rotate-180')} />
        </button>
      ) : (
        <h1 className="cal-title truncate">{title}</h1>
      )}
      {subtitle && <p className="truncate text-[13px] text-muted">{subtitle}</p>}
      {phone && menu && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setMenu(false)} aria-hidden="true" />
          <div role="menu" className="glass-strong absolute left-0 top-full z-40 mt-1 w-48 overflow-hidden rounded-2xl p-1 shadow-xl"
            onKeyDown={(e) => e.key === 'Escape' && setMenu(false)}>
            {VIEWS.map((v) => (
              <button key={v} role="menuitemradio" aria-checked={view === v} type="button" onClick={() => setViewSaved(v)}
                className={cx('focus-ring flex min-h-[var(--tap)] w-full items-center rounded-xl px-3 text-left text-[15px] font-medium', view === v ? 'chip-active' : 'hover:bg-[rgb(var(--line)/0.06)]')}>
                {LABEL[v]}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );

  // Телефон — компактно: [заголовок ▾] [Сегодня] [+]; ниже переключатель (в «Месяце»/«Годе» — со стрелками по бокам).
  // В сетке по часам дни листаются свайпом, поэтому стрелки там не нужны.
  const header = phone ? (
    <header className="cal-header hairline flex flex-col gap-3 border-b p-4">
      <div className="flex min-w-0 items-center gap-1.5">
        {titleBlock}
        {todayBtn}
        <Button variant="primary" size="icon" className="btn-pill shrink-0" aria-label="Добавить событие" onClick={() => setCreating({ date: cursor })}><Plus size={22} /></Button>
      </div>
      {grid ? switcher : <div className="flex items-center gap-1">{prevBtn}{switcher}{nextBtn}</div>}
    </header>
  ) : (
    <header className="cal-header hairline flex flex-col gap-3 border-b p-4 sm:px-6 sm:py-5 2xl:flex-row 2xl:items-center 2xl:gap-4">
      <div className="flex min-w-0 flex-1 items-center gap-1">
        {titleBlock}
        {prevBtn}
        {nextBtn}
      </div>
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        {switcher}
        <div className="grid grid-cols-2 gap-2 md:ml-auto md:flex md:shrink-0">
          {todayBtn}
          <Button variant="primary" className="btn-pill" icon={<Plus size={18} />} onClick={() => setCreating({ date: cursor })}>Добавить событие</Button>
        </div>
      </div>
    </header>
  );

  const card = (body?: ReactNode) => (
    <Card pad={false} className="overflow-hidden">
      {header}
      <div key={view} className="cal-view-in">{body}</div>
    </Card>
  );

  return (
    <div className="pt-2">
      {view === 'month' && (
        <div className="grid items-start gap-4 lg:grid-cols-[1fr_340px]">
          {card(<MonthGrid cursor={cursor} from={range[0]} occ={occ} tasks={tasks} onSelect={setCursor} onOpenDay={openDay} />)}
          <Agenda date={cursor} people={people} occ={occ.filter((o) => o.date === cursor)} tasks={tasks.filter((t) => t.date === cursor)} onOpen={setOpenOcc} onTask={setTask} onAdd={() => setCreating({ date: cursor })} />
        </div>
      )}

      {grid && card(
        <TimeGrid
          start={gridStart}
          visible={grid.visible}
          step={grid.step}
          people={people}
          onStartChange={setCursor}
          onOpen={setOpenOcc}
          onCreate={(date, start) => setCreating({ date, start })}
        />,
      )}

      {view === 'year' && card(
        <YearGrid year={Number(cursor.slice(0, 4))} occ={occ} tasks={tasks} onDay={openDay} onMonth={(d) => { setCursor(d); setViewSaved('month'); }} />,
      )}

      <EventEditor
        open={!!openOcc || !!creating}
        event={openOcc?.event}
        occurrenceDate={openOcc?.date}
        defaults={creating ?? undefined}
        onClose={() => { setOpenOcc(null); setCreating(null); }}
      />
      <TaskEditor open={!!task} task={task} onClose={() => setTask(null)} />
    </div>
  );
}

function weekTitle(a: DateStr, b: DateStr) {
  const da = fromDateStr(a), db_ = fromDateStr(b);
  if (da.getMonth() === db_.getMonth()) return `${da.getDate()}–${db_.getDate()} ${MONTHS_GEN[da.getMonth()]}`;
  return `${da.getDate()} ${MONTHS_GEN[da.getMonth()].slice(0, 3)} – ${db_.getDate()} ${MONTHS_GEN[db_.getMonth()].slice(0, 3)}`;
}

/** Вид «Год»: 12 маленьких месяцев, точки в днях с событиями. День → «День», название месяца → «Месяц». */
function YearGrid({ year, occ, tasks, onDay, onMonth }: {
  year: number; occ: Occurrence[]; tasks: Task[]; onDay: (d: DateStr) => void; onMonth: (d: DateStr) => void;
}) {
  const t0 = today();
  const byDay = useMemo(() => {
    const m = new Map<DateStr, string[]>();
    for (const o of occ) m.set(o.date, [...(m.get(o.date) ?? []), o.event.color]);
    return m;
  }, [occ]);
  const taskDays = useMemo(() => new Set(tasks.filter((t) => !t.done).map((t) => t.date!)), [tasks]);
  const curRef = useRef<HTMLElement>(null);
  // Текущий год: сразу показать текущий месяц (на iPhone месяцы идут одной колонкой)
  useEffect(() => { if (!matchMedia('(min-width: 640px)').matches) curRef.current?.scrollIntoView({ block: 'start' }); }, [year]);
  return (
    <div className="grid gap-x-6 gap-y-6 p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-3 2xl:grid-cols-4">
      {MONTHS_NOM.map((name, mi) => {
        const first = `${year}-${String(mi + 1).padStart(2, '0')}-01`;
        const from = startOfWeek(first);
        const lead = Math.round((fromDateStr(first).getTime() - fromDateStr(from).getTime()) / 86400000);
        const days = fromDateStr(endOfMonth(first)).getDate();
        const isCur = t0.slice(0, 7) === first.slice(0, 7);
        return (
          <section key={mi} ref={isCur ? curRef : undefined} className="scroll-mt-4" aria-label={`${name} ${year}`}>
            <button type="button" onClick={() => onMonth(first)} className={cx('focus-ring mb-2 rounded-lg px-1 text-[15px] font-semibold hover:underline', isCur && 'text-[var(--ds-today,#1d4ed8)]')}>
              {name}
            </button>
            <div className="grid grid-cols-7 text-center text-[12px] font-semibold uppercase tracking-wide text-muted">
              {WEEKDAYS_SHORT.map((w) => <span key={w} className="py-1">{w}</span>)}
            </div>
            <div className="grid grid-cols-7 gap-y-0.5 text-center">
              {Array.from({ length: lead }, (_, i) => <span key={'l' + i} aria-hidden="true" />)}
              {Array.from({ length: days }, (_, i) => {
                const d = `${first.slice(0, 8)}${String(i + 1).padStart(2, '0')}`;
                const colors = byDay.get(d) ?? [];
                const hasTask = taskDays.has(d);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onDay(d)}
                    aria-label={`${fmtDayLong(d)}${colors.length ? `, событий: ${colors.length}` : ''}${hasTask ? ', есть задачи' : ''}`}
                    className="focus-ring relative mx-auto flex h-9 w-9 flex-col items-center justify-center rounded-full text-[13px] font-medium tabular-nums hover:bg-[rgb(var(--line)/0.06)]"
                  >
                    <span className={cx('grid h-7 w-7 place-items-center rounded-full', d === t0 && 'grad-accent font-bold')}>{i + 1}</span>
                    {(colors.length > 0 || hasTask) && (
                      <span className="absolute bottom-0 flex gap-0.5">
                        {[...new Set(colors)].slice(0, 3).map((c) => <span key={c} className="ev-dot" style={evVars(c)} />)}
                        {!colors.length && hasTask && <span className="ev-dot" style={evVars('#14b8a6')} />}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function MonthGrid({ cursor, from, occ, tasks, onSelect, onOpenDay }: {
  cursor: DateStr; from: DateStr; occ: Occurrence[]; tasks: Task[]; onSelect: (d: DateStr) => void; onOpenDay: (d: DateStr) => void;
}) {
  const t0 = today();
  const month = cursor.slice(0, 7);
  const weeks = Math.round((fromDateStr(addDays(startOfWeek(endOfMonth(cursor)), 7)).getTime() - fromDateStr(from).getTime()) / (7 * 86400000));
  return (
    <div className="p-2 sm:p-4">
      <div className="grid grid-cols-7 pb-2 text-center text-[12px] font-semibold uppercase tracking-wide text-muted">
        {WEEKDAYS_SHORT.map((w) => <div key={w}>{w}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: weeks * 7 }, (_, i) => addDays(from, i)).map((d) => {
          const dayOcc = occ.filter((o) => o.date === d);
          const dayTasks = tasks.filter((t) => t.date === d && !t.done);
          const inMonth = d.slice(0, 7) === month;
          return (
            <button
              key={d}
              data-drop={`day:${d}`}
              onClick={() => onSelect(d)}
              onDoubleClick={() => onOpenDay(d)}
              className={cx(
                'drop-zone focus-ring flex min-h-[3.4rem] flex-col items-center rounded-2xl p-1 text-left transition sm:min-h-[5.5rem] sm:items-stretch',
                d === cursor && d !== t0 ? 'bg-[rgb(var(--line)/0.06)] ring-1 ring-[rgb(var(--fg)/0.35)]' : 'hover:bg-[rgb(var(--line)/0.05)]',
                !inMonth && 'text-muted',
              )}
              aria-label={`${fmtRelative(d)}: событий ${dayOcc.length}, задач ${dayTasks.length}`}
            >
              <span className={cx('grid h-7 w-7 place-items-center rounded-full text-[13px] tabular-nums sm:mb-0.5', inMonth ? 'font-semibold' : 'font-normal', d === t0 && 'grad-accent text-slate-950 sm:self-start')}>
                {fromDateStr(d).getDate()}
              </span>
              {/* iPhone: точки, ноутбук: названия */}
              <span className="mt-0.5 flex flex-wrap justify-center gap-0.5 sm:hidden">
                {dayOcc.slice(0, 3).map((o, i) => <span key={i} className="ev-dot" style={evVars(o.event.color)} />)}
                {dayTasks.length > 0 && <span className="h-1.5 w-1.5 rounded-full bg-teal-300/70 ring-1 ring-teal-400" />}
              </span>
              <span className="hidden space-y-0.5 sm:block">
                {dayOcc.slice(0, 2).map((o, i) => (
                  <DraggableEvent as="span" key={i} occ={o} className="ev-card block cursor-grab truncate rounded-full border px-2 py-px text-[12px] font-semibold" style={evVars(o.event.color)}>{o.event.start ? o.event.start + ' ' : ''}{o.event.title}</DraggableEvent>
                ))}
                {(dayOcc.length > 2 || dayTasks.length > 0) && (
                  <span className="block truncate px-1 text-[12px] text-muted">
                    {dayOcc.length > 2 ? `+${dayOcc.length - 2} соб. ` : ''}{dayTasks.length ? `☐ ${dayTasks.length}` : ''}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
      <p className="px-1 pt-2 text-[12px] text-muted">
        <span className="sm:hidden">Перенести: удерживайте событие или задачу в списке дня и ведите пальцем на нужный день.</span>
        <span className="hidden sm:inline">Перенести: перетащите событие на другой день (или из списка справа).</span>
      </p>
    </div>
  );
}

function Agenda({ date, occ, tasks, people, onOpen, onTask, onAdd, compact }: {
  date: DateStr; occ: Occurrence[]; tasks: Task[]; people: PeopleMap; onOpen: (o: Occurrence) => void; onTask: (t: Task) => void; onAdd: () => void; compact?: boolean;
}) {
  const empty = !occ.length && !tasks.length;
  return (
    <Card
      data-drop={`day:${date}`}
      title={<span className={date === today() ? 'text-[var(--ds-today,#1d4ed8)]' : ''}>{fmtRelative(date)}</span>}
      action={<Button size="icon" variant="ghost" className="btn-pill" onClick={onAdd} aria-label="Добавить событие"><Plus size={18} /></Button>}
      className={cx('drop-zone', compact && '!py-3')}
    >
      {empty ? (
        compact ? <p className="text-sm text-muted">Свободно</p> : <Empty title="Свободный день" hint="Нажмите «+», чтобы добавить событие." />
      ) : (
        <div className="space-y-2">
          {occ.map((o) => (
            <DraggableEvent key={o.event.id + o.date} occ={o} onClick={() => onOpen(o)} className="focus-ring block w-full rounded-2xl">
              <EventRow ev={o.event} people={people} />
            </DraggableEvent>
          ))}
          {tasks.length > 0 && (
            <div className={occ.length ? 'hairline border-t pt-1' : ''}>
              <AnimatePresence initial={false}>
                {tasks.map((t) => <DraggableTask key={t.id} task={t} onOpen={onTask} />)}
              </AnimatePresence>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

// ---------- Перетаскивание на другой день (палец — долгое нажатие, мышь — сразу) ----------

/** Перенос по ключу цели `day:YYYY-MM-DD` (ячейка месяца или карточка дня в списке недели) */
function useDropOnDay() {
  const toast = useToast();
  const dayOf = (key: string) => (key.startsWith('day:') ? key.slice(4) : null);
  return {
    event: async (o: Occurrence, key: string) => {
      const d = dayOf(key);
      if (!d || d === o.date) return;
      await moveEvent(o.event.id, o.date, d);
      toast.show(`Перенесено: ${fmtRelative(d).toLowerCase()}${o.event.recurrence ? ' (вся серия)' : ''}`, { undo: true });
    },
    task: async (t: Task, key: string) => {
      const d = dayOf(key);
      if (!d || d === t.date) return;
      await moveTask(t.id, d);
      toast.show(`Задача — на ${fmtRelative(d).toLowerCase()}`, { undo: true });
    },
  };
}

function DraggableEvent({ occ, as = 'button', className, style, onClick, children }: {
  occ: Occurrence; as?: 'button' | 'span'; className?: string; style?: CSSProperties; onClick?: () => void; children: ReactNode;
}) {
  const drop = useDropOnDay();
  const drag = useTouchDrag({ onDrop: (key) => drop.event(occ, key) });
  const Comp = as;
  return <Comp {...drag} {...(as === 'button' ? { type: 'button' as const } : {})} onClick={onClick} className={className} style={style}>{children}</Comp>;
}

function DraggableTask({ task, onOpen }: { task: Task; onOpen: (t: Task) => void }) {
  const drop = useDropOnDay();
  const drag = useTouchDrag({ onDrop: (key) => drop.task(task, key) });
  return <ul {...drag}><TaskItem task={task} onOpen={onOpen} showDate={false} compact /></ul>;
}
