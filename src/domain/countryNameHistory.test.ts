import { describe, expect, it } from 'vitest';
import type { Country, TimelineEvent } from './model';
import { countryNameAtCursor, replayCountryNames } from './countryNameHistory';

const country: Country = { id: 'country:a', initialName: '旧国', name: '新国', color: '#0072B2' };
const events: TimelineEvent[] = [
    { id: 'event:first', at: { year: 10 }, order: 0, title: '第一次改名', tags: [], relatedCountryIds: ['country:a'], changes: [{ type: 'country-name-set', countryId: 'country:a', name: '中国' }] },
    { id: 'event:second', at: { year: 10 }, order: 1, title: '第二次改名', tags: [], relatedCountryIds: ['country:a'], changes: [{ type: 'country-name-set', countryId: 'country:a', name: '新国' }] },
];

describe('country name history', () => {
    it('uses the initial name before rename events and the latest name at year end', () => {
        expect(countryNameAtCursor(country, events, { year: 9 })).toBe('旧国');
        expect(countryNameAtCursor(country, events, { year: 10 })).toBe('新国');
    });

    it('stops after an exact event cursor in the same year', () => {
        expect(countryNameAtCursor(country, events, { year: 10 }, 'event:first')).toBe('中国');
        expect(countryNameAtCursor(country, events, { year: 10 }, 'event:second')).toBe('新国');
    });

    it('replays all countries and rejects a stale event cursor', () => {
        const names = replayCountryNames([country, { id: 'country:b', name: '乙国', color: '#D55E00' }], events, { year: 10 });
        expect(Object.fromEntries(names)).toEqual({ 'country:a': '新国', 'country:b': '乙国' });
        expect(() => replayCountryNames([country], events, { year: 10 }, 'event:missing')).toThrow('游标不存在');
    });
});
