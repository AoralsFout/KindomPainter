import { describe, expect, it } from 'vitest';
import type { TimelineEvent } from './model';
import {
    compareWorldDates,
    isValidEventOrder,
    isValidWorldDate,
    sortTimelineEvents,
    timelineEditingBounds,
} from './timeline';

function event(id: string, year: number, order: number): TimelineEvent {
    return {
        id,
        at: { year },
        order,
        title: id,
        tags: [],
        relatedCountryIds: [],
        changes: [],
    };
}

describe('world dates', () => {
    it.each([
        [{ year: -1200 }, true],
        [{ year: 0 }, true],
        [{ year: Number.MAX_SAFE_INTEGER }, true],
        [{ year: 1.5 }, false],
        [{ year: Number.POSITIVE_INFINITY }, false],
        [{ year: '100' }, false],
        [null, false],
    ])('validates integer-year dates (%j)', (value, expected) => {
        expect(isValidWorldDate(value)).toBe(expected);
    });

    it('orders dates chronologically, including years before zero', () => {
        expect(compareWorldDates({ year: -2 }, { year: 10 })).toBeLessThan(0);
        expect(compareWorldDates({ year: 10 }, { year: 10 })).toBe(0);
        expect(compareWorldDates({ year: 11 }, { year: 10 })).toBeGreaterThan(0);
    });
});

describe('timeline event order', () => {
    it.each([
        [0, true],
        [12, true],
        [-1, false],
        [0.5, false],
        [Number.POSITIVE_INFINITY, false],
    ])('validates order %s', (value, expected) => {
        expect(isValidEventOrder(value)).toBe(expected);
    });

    it('sorts by year, explicit order, and then stable id tie-breaker', () => {
        const original = [
            event('event-c', 100, 1),
            event('event-b', 100, 0),
            event('event-a', 100, 0),
            event('event-old', 20, 9),
        ];

        const sorted = sortTimelineEvents(original);

        expect(sorted.map(({ id }) => id)).toEqual([
            'event-old',
            'event-a',
            'event-b',
            'event-c',
        ]);
        expect(original.map(({ id }) => id)).toEqual([
            'event-c',
            'event-b',
            'event-a',
            'event-old',
        ]);
    });
});

describe('timeline editing bounds', () => {
    it('keeps a rolling future and past window around authored history', () => {
        expect(timelineEditingBounds([], { year: 0 })).toEqual({ minimumYear: -100, maximumYear: 100 });
        expect(timelineEditingBounds([event('event:a', 100, 0)], { year: 100 })).toEqual({ minimumYear: 0, maximumYear: 200 });
        expect(timelineEditingBounds([event('event:ancient', -800, 0)], { year: -750 })).toEqual({ minimumYear: -900, maximumYear: 100 });
    });
});
