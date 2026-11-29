import { describe, expect, it } from 'vitest';
import { EVENT_COLORS, eventColorName } from './categories';
import { initials, endTime } from '@/modules/calendar/EventCard';
import { mapsUrl } from '@/modules/calendar/EventEditor';

describe('календарь: цвета, инициалы, место', () => {
  it('у каждого цвета события есть уникальное название', () => {
    expect(new Set(EVENT_COLORS.map((c) => c.name)).size).toBe(EVENT_COLORS.length);
    expect(eventColorName('#10B981')).toBe('Изумруд');
    expect(eventColorName('#123456')).toBe('Свой цвет');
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
