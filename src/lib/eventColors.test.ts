import { describe, expect, it } from 'vitest';
import { EVENT_COLORS, eventColorName, eventPair } from './categories';
import { initials, endTime } from '@/modules/calendar/EventCard';
import { mapsUrl } from '@/modules/calendar/EventEditor';

describe('календарь: цвета, инициалы, место', () => {
  it('у каждого цвета события есть уникальное название', () => {
    expect(new Set(EVENT_COLORS.map((c) => c.name)).size).toBe(EVENT_COLORS.length);
    expect(eventColorName('#22C55E')).toBe('Зелёный');
    expect(eventColorName('#123456')).toBe('Свой цвет');
  });
  it('старые цвета событий попадают в ближайшую пару', () => {
    expect(eventPair('#3b82f6')).toBe('blue');
    expect(eventPair('#10b981')).toBe('teal');    // старый «Изумруд» — ближе к бирюзе
    expect(eventPair('#2dd4bf')).toBe('teal');
    expect(eventPair('#fbbf24')).toBe('orange');  // янтарь
    expect(eventPair('#f472b6')).toBe('pink');
    expect(eventPair('#38bdf8')).toBe('sky');
    expect(eventPair('#a78bfa')).toBe('violet');
    expect(eventPair('#f43f5e')).toBe('red');
    expect(eventPair('#94a3b8')).toBe('blue');    // серый
  });
  it('инициалы участника', () => {
    expect(initials('Мама')).toBe('М');
    expect(initials('али каримов')).toBe('АК');
  });
  it('конец события не уходит за полночь', () => {
    expect(endTime({ start: '13:30', duration: 60 })).toBe('14:30');
    expect(endTime({ start: '23:30', duration: 120 })).toBe('23:59');
  });
  it('ссылка на место в Картах', () => {
    expect(mapsUrl(' Кафе «Чайхана» ')).toBe('https://maps.apple.com/?q=' + encodeURIComponent('Кафе «Чайхана»'));
  });
});
