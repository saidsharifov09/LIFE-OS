// Сетка по часам для видов «День», «3 дня» и «Неделя» (Этап 12, по макету).
// Колонки дней — лента с горизонтальной прокруткой и «щелчком» по дню (по неделе — в виде «Неделя»);
// колонка часов и шапка дней закреплены. Лента подгружает дни по краям, поэтому листать можно бесконечно.
// Перенос события: мышью — сразу, пальцем — долгим нажатием (~0,4 с), чтобы не мешать свайпу дней.
// Все размеры — токены (--cal-hour, --cal-time-w, --cal-head-h, --cal-inset) из src/styles/tokens.css.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { MapPin } from 'lucide-react';
import { db } from '@/db/db';
import type { DateStr } from '@/db/types';
import { alive, eventsInRange, moveEvent, sortTasks, type Occurrence } from '@/actions';
import { addDays, diffDays, fmtDayLong, fmtRelative, fromDateStr, minToTime, nowTime, timeToMin, today, WEEKDAYS_SHORT, weekday } from '@/lib/dates';
import { cx } from '@/lib/format';
import { useToast } from '@/ui/overlay';
import { Avatars, endTime, evVars, TimePills, type PeopleMap } from './EventCard';

const SNAP_MIN = 15;     // шаг переноса, минут
const HOLD_MS = 400;     // долгое нажатие пальцем перед переносом
const MOVE_TOL = 8;      // px — сдвиг, после которого это уже прокрутка, а не нажатие

/** Читает размер-токен в px (например, --cal-hour) — значения зависят от ширины экрана */
function useTokenPx(name: string, fallback: number) {
  const read = useCallback(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || fallback, [name, fallback]);
  const [v, setV] = useState(read);
  useEffect(() => {
    const on = () => setV(read());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, [read]);
  return v;
}

interface Placed { occ: Occurrence; top: number; height: number; col: number; cols: number }

/** Раскладка пересекающихся событий по колонкам */
function layout(list: Occurrence[], hour: number): Placed[] {
  const items = list
    .filter((o) => o.event.start)
    .map((o) => {
      const s = timeToMin(o.event.start!);
      return { occ: o, s, e: s + Math.max(o.event.duration, 20) };
    })
    .sort((a, b) => a.s - b.s);
  const out: Placed[] = [];
  let cluster: typeof items = [];
  let clusterEnd = -1;
  const flush = () => {
    const colsEnd: number[] = [];
    const assigned = cluster.map((it) => {
      let c = colsEnd.findIndex((end) => end <= it.s);
      if (c === -1) { c = colsEnd.length; colsEnd.push(it.e); } else colsEnd[c] = it.e;
      return { it, c };
    });
    for (const { it, c } of assigned) {
      out.push({ occ: it.occ, top: (it.s / 60) * hour, height: Math.max(((it.e - it.s) / 60) * hour, 28), col: c, cols: colsEnd.length });
    }
    cluster = [];
  };
  for (const it of items) {
    if (cluster.length && it.s >= clusterEnd) flush();
    cluster.push(it);
    clusterEnd = Math.max(clusterEnd, it.e);
  }
  if (cluster.length) flush();
  return out;
}

interface DragState { key: string; occ: Occurrence; x: number; y: number; dx: number; dy: number; active: boolean; touch: boolean }

export function TimeGrid({ start, visible, step, people, onStartChange, onOpen, onCreate }: {
  /** Первый видимый день (для недели — понедельник) */
  start: DateStr;
  /** Сколько дней видно: 1, 3 или 7 */
  visible: number;
  /** Шаг «щелчка» при листании: 1 — по дню, 7 — по неделе */
  step: number;
  people: PeopleMap;
  /** Пользователь пролистал ленту — новый первый видимый день */
  onStartChange: (d: DateStr) => void;
  onOpen: (o: Occurrence) => void;
  onCreate: (date: DateStr, time: string) => void;
}) {
  const toast = useToast();
  const HOUR = useTokenPx('--cal-hour', 88);
  const TIME_W = useTokenPx('--cal-time-w', 52);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [colW, setColW] = useState(0);
  const pad = Math.max(7, visible * 2);           // запас дней с каждой стороны (кратен шагу)
  const padDays = Math.ceil(pad / step) * step;
  const [base, setBase] = useState(() => addDays(start, -padDays));
  const len = padDays * 2 + visible;
  const days = useMemo(() => Array.from({ length: len }, (_, i) => addDays(base, i)), [base, len]);
  const reported = useRef(start);
  const pendingLeft = useRef<number | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  dragRef.current = drag;
  const holdTimer = useRef<number>();
  const [now, setNow] = useState(nowTime());
  const t0 = today();

  // Данные — на всё окно ленты
  const occ = useLiveQuery(() => eventsInRange(days[0], days[len - 1]), [days[0], len]) ?? [];
  const tasks = useLiveQuery(async () => (await db.tasks.toArray())
    .filter((t) => alive(t) && t.date && t.date >= days[0] && t.date <= days[len - 1]).sort(sortTasks), [days[0], len]) ?? [];

  // Ширина колонки = (ширина ленты − колонка часов) / число видимых дней
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () => setColW(Math.max(1, (el.clientWidth - TIME_W) / visible));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [visible, TIME_W]);

  // Сменился вид (1/3/7 дней) — пересобрать окно вокруг start
  const shape = useRef(`${visible}/${step}`);
  useEffect(() => {
    if (shape.current === `${visible}/${step}`) return;
    shape.current = `${visible}/${step}`;
    pendingLeft.current = padDays;
    reported.current = start;
    setBase(addDays(start, -padDays));
  }, [visible, step]); // eslint-disable-line react-hooks/exhaustive-deps

  // Прокрутка к нужному дню: после пересборки окна, изменения ширины или команды извне («Сегодня», стрелки)
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || !colW) return;
    if (pendingLeft.current !== null) {
      el.scrollLeft = pendingLeft.current * colW;
      pendingLeft.current = null;
      return;
    }
    if (start === reported.current) { el.scrollLeft = diffDays(base, start) * colW; return; }
    reported.current = start;
    const idx = diffDays(base, start);
    if (idx >= visible && idx <= len - 2 * visible) {
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollTo({ left: idx * colW, behavior: reduce || Math.abs(el.scrollLeft / colW - idx) > visible * 2 ? 'auto' : 'smooth' });
    } else {
      pendingLeft.current = padDays;
      setBase(addDays(start, -padDays));
    }
  }, [start, colW, base]); // eslint-disable-line react-hooks/exhaustive-deps

  // Начальная вертикальная прокрутка: за час до текущего времени (или к 8:00)
  useEffect(() => {
    const h = start <= t0 && t0 <= addDays(start, visible - 1) ? Math.max(0, new Date().getHours() - 1) : 8;
    scrollRef.current?.scrollTo({ top: Math.min(h, 16) * HOUR });
    const id = setInterval(() => setNow(nowTime()), 60000);
    return () => clearInterval(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Остановилась прокрутка — сообщить первый видимый день; у края окна — дозагрузить дни
  const scrollEndTimer = useRef<number>();
  const onScroll = () => {
    window.clearTimeout(scrollEndTimer.current);
    scrollEndTimer.current = window.setTimeout(() => {
      const el = scrollRef.current;
      if (!el || !colW || dragRef.current?.active) return;
      const idx = Math.round(el.scrollLeft / colW);
      const d = addDays(base, idx);
      if (d !== reported.current) { reported.current = d; onStartChange(d); }
      if (idx < visible || idx > len - 2 * visible) {
        pendingLeft.current = padDays;
        setBase(addDays(d, -padDays));
      }
    }, 140);
  };

  // Палец: пока идёт перенос события — страница и лента не прокручиваются
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const block = (e: TouchEvent) => { if (dragRef.current?.active) e.preventDefault(); };
    el.addEventListener('touchmove', block, { passive: false });
    return () => el.removeEventListener('touchmove', block);
  }, []);

  const onDown = (e: RPointerEvent, o: Occurrence, key: string) => {
    if (e.button !== 0) return;
    const touch = e.pointerType !== 'mouse';
    const st: DragState = { key, occ: o, x: e.clientX, y: e.clientY, dx: 0, dy: 0, active: !touch, touch };
    if (!touch) (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDrag(st);
    if (touch) {
      const target = e.currentTarget as HTMLElement, pid = e.pointerId;
      holdTimer.current = window.setTimeout(() => {
        if (!dragRef.current || dragRef.current.key !== key) return;
        try { target.setPointerCapture(pid); } catch { /* палец уже отпущен */ }
        navigator.vibrate?.(12);
        setDrag({ ...dragRef.current, active: true });
      }, HOLD_MS);
    }
  };
  const onMove = (e: RPointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.active) {
      // Палец сдвинулся до долгого нажатия — это прокрутка, перенос отменяется
      if (Math.abs(dx) > MOVE_TOL || Math.abs(dy) > MOVE_TOL) { window.clearTimeout(holdTimer.current); setDrag(null); }
      return;
    }
    setDrag({ ...d, dx, dy });
  };
  const onUp = async () => {
    window.clearTimeout(holdTimer.current);
    const d = dragRef.current;
    setDrag(null);
    if (!d) return;
    const moved = Math.abs(d.dx) > 6 || Math.abs(d.dy) > 6;
    if (!moved) { onOpen(d.occ); return; }
    if (!d.active) return;
    const o = d.occ;
    const dayShift = Math.round(d.dx / colW);
    const minShift = Math.round(((d.dy / HOUR) * 60) / SNAP_MIN) * SNAP_MIN;
    if (!dayShift && !minShift) return;
    const to = addDays(o.date, dayShift);
    const newStart = minToTime(Math.min(24 * 60 - SNAP_MIN, Math.max(0, timeToMin(o.event.start!) + minShift)));
    await moveEvent(o.event.id, o.date, to, newStart);
    toast.show(`Перенесено: ${fmtRelative(to).toLowerCase()}, ${newStart}${o.event.recurrence ? ' (вся серия)' : ''}`, { undo: true });
  };
  const onCancel = () => { window.clearTimeout(holdTimer.current); setDrag(null); };

  const allDay = occ.filter((o) => !o.event.start);
  const untimed = tasks.filter((t) => !t.time);
  const hasTop = allDay.length > 0 || untimed.length > 0;
  const narrow = colW < 96;
  const gridW = TIME_W + days.length * colW;

  return (
    <div
      ref={scrollRef}
      onScroll={onScroll}
      className="cal-scroll relative overflow-auto overscroll-x-contain"
      style={{ scrollPaddingLeft: TIME_W }}
      aria-label={`Сетка по часам: ${fmtDayLong(start)}${visible > 1 ? ` и ещё ${visible - 1} дн.` : ''}`}
    >
      <div style={{ width: gridW || '100%' }}>
        {/* Шапка дней — закреплена сверху */}
        <div className="cal-head sticky top-0 z-30 flex">
          <div className="cal-corner sticky left-0 z-10 shrink-0" style={{ width: TIME_W }} />
          {days.map((d, i) => (
            <div key={d} className={cx('cal-day-head shrink-0', i % step === 0 && 'cal-snap')} style={{ width: colW }}>
              <div className={cx('cal-day-label', d === t0 && 'is-today', colW < 72 && 'is-stacked')} aria-label={fmtDayLong(d)}>
                <span className="cal-wd">{WEEKDAYS_SHORT[weekday(d)]}</span>
                <span className="cal-dn">{fromDateStr(d).getDate()}</span>
              </div>
              {hasTop && (
                <div className="cal-allday">
                  {allDay.filter((o) => o.date === d).map((o) => (
                    <button key={o.event.id + d} type="button" onClick={() => onOpen(o)} className="ev-card focus-ring cal-chip" style={evVars(o.event.color)}>{o.event.title}</button>
                  ))}
                  {(() => {
                    const list = untimed.filter((t) => t.date === d);
                    if (!list.length) return null;
                    // Узкая колонка: обрезанные названия нечитаемы — одна плашка с числом задач (полный список — в «Задачах»)
                    if (colW < 140) return <div className="cal-task-chip text-center" aria-label={`Задачи без времени: ${list.map((t) => t.title).join(', ')}`}>☐ {list.length}</div>;
                    return (
                      <>
                        {list.slice(0, 2).map((t) => <div key={t.id} className={cx('cal-task-chip', t.done && 'is-done')}>☐ {t.title}</div>)}
                        {list.length > 2 && <div className="cal-more">+{list.length - 2}</div>}
                      </>
                    );
                  })()}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="relative flex" style={{ height: 24 * HOUR }}>
          {/* Колонка часов — закреплена слева */}
          <div className="cal-times sticky left-0 z-20 shrink-0" style={{ width: TIME_W }} aria-hidden="true">
            {Array.from({ length: 24 }).map((_, h) => (
              <div key={h} className="relative" style={{ height: HOUR }}>
                {h > 0 && <span className="cal-time">{String(h).padStart(2, '0')}:00</span>}
              </div>
            ))}
          </div>

          {days.map((d, i) => {
            const placed = layout(occ.filter((o) => o.date === d), HOUR);
            const timedTasks = tasks.filter((t) => t.date === d && t.time);
            return (
              <div
                key={d}
                className={cx('cal-col relative shrink-0', i % step === 0 && 'cal-snap')}
                style={{ width: colW, backgroundSize: `100% ${HOUR / 2}px` }}
                onClick={(e) => {
                  if (e.target !== e.currentTarget) return;
                  onCreate(d, minToTime(Math.floor(((e.nativeEvent.offsetY / HOUR) * 60) / 30) * 30));
                }}
              >
                {d === t0 && (
                  <div className="cal-now pointer-events-none absolute inset-x-0 z-20" style={{ top: (timeToMin(now) / 60) * HOUR }} aria-hidden="true" />
                )}
                {timedTasks.map((t) => (
                  <div key={t.id} className={cx('cal-task-chip pointer-events-none absolute z-0', t.done && 'is-done')}
                    style={{ top: (timeToMin(t.time!) / 60) * HOUR + 2, left: narrow ? 'var(--cal-inset)' : '45%', right: 'var(--cal-inset)' }}>
                    ☐ {t.title}
                  </div>
                ))}
                {placed.map((p) => {
                  const key = p.occ.event.id + p.occ.date;
                  const isDrag = drag?.key === key && drag.active;
                  const ev = p.occ.event;
                  const h = p.height - 4;
                  const w = colW / p.cols;
                  const tiny = w < 96;           // узкая колонка (неделя на телефоне, пересечения)
                  const short = h < 56;          // короткое событие — одной строкой
                  return (
                    <div
                      key={key}
                      role="button"
                      tabIndex={0}
                      aria-label={`${ev.title}, ${fmtRelative(p.occ.date)}, ${ev.start}–${endTime(ev)}${ev.place ? ', ' + ev.place : ''}`}
                      onKeyDown={(e) => e.key === 'Enter' && onOpen(p.occ)}
                      onPointerDown={(e) => onDown(e, p.occ, key)}
                      onPointerMove={onMove}
                      onPointerUp={onUp}
                      onPointerCancel={onCancel}
                      onContextMenu={(e) => e.preventDefault()}
                      className={cx(
                        'ev-card cal-event focus-ring absolute z-10 flex select-none overflow-hidden border text-left',
                        short && !tiny ? 'is-short items-center' : 'flex-col',
                        tiny && 'is-tiny',
                        isDrag && 'is-dragging',
                      )}
                      style={{
                        ...evVars(ev.color),
                        top: p.top + 2, height: h,
                        left: `calc(${(p.col / p.cols) * 100}% + var(--cal-inset))`, width: `calc(${100 / p.cols}% - 2 * var(--cal-inset))`,
                        transform: isDrag ? `translate(${drag!.dx}px, ${drag!.dy}px)` : undefined,
                      }}
                    >
                      {tiny ? (
                        // Внутри карточки меньше ~40 px — текст 12 px не помещается: цветной блок, название — в aria-label и по нажатию
                        w - 18 < 40 ? <span className="sr-only">{ev.title}</span> : <span className="cal-ev-title cal-ev-wrap">{ev.title}</span>
                      ) : short ? (
                        <>
                          <span className="ev-pill shrink-0">{ev.start}</span>
                          <span className="cal-ev-title min-w-0 flex-1 truncate">{ev.title}</span>
                        </>
                      ) : (
                        <>
                          {/* Сначала перенос на 2 строки, потом многоточие; в узкой и невысокой карточке время уходит в подпись (aria-label) */}
                          <span className={cx('cal-ev-title shrink-0', h < 60 ? 'line-clamp-1' : h < 132 ? 'line-clamp-2' : 'line-clamp-3')}>{ev.title}</span>
                          {ev.place && h >= 120 && (
                            <span className="cal-ev-sub"><MapPin size={12} className="shrink-0" /><span className="truncate">{ev.place}</span></span>
                          )}
                          {!(w < 150 && h < 84) && <span className="mt-auto flex flex-col gap-1.5 pt-1">
                            {h >= 132 && <Avatars ids={ev.personIds} people={people} size={24} />}
                            {w >= 150 ? <TimePills ev={ev} /> : <span className="flex"><span className="ev-pill">{ev.start}</span></span>}
                          </span>}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
