import { describe, expect, it } from 'vitest';
import type { TimelineEvent } from '@/domain/model';
import { replayTerritoryHistory, replayTerritoryOwnershipAtEvent } from './ownershipReplay';

const countries = [
    { id: 'country:a', name: '甲国', color: '#0072B2' },
    { id: 'country:b', name: '乙国', color: '#D55E00' },
];

function event(id: string, year: number, order: number, targetCountryId: string, start: number, length: number): TimelineEvent {
    return { id, at: { year }, order, title: id, tags: [], relatedCountryIds: [], changes: [{ type: 'territory-overlay', targetCountryId, sourceComponentId: `component:${targetCountryId}:0`, stroke: [{ u: .1, v: .1 }, { u: .2, v: .2 }], affectedCells: { encoding: 'rle-v1', runs: [{ start, length }] } }] };
}

describe('linear territory history replay', () => {
    const events = [
        event('event:b-late', 100, 2, 'country:b', 11, 2),
        event('event:a-foundation', 0, 0, 'country:a', 10, 3),
        event('event:a-same-year-first', 100, 1, 'country:a', 13, 2),
        event('event:unclaim', 200, 0, 'country:unclaimed', 10, 1),
    ];

    it('reconstructs arbitrary years using year, explicit order and id ordering', () => {
        const year99 = replayTerritoryHistory(countries, events, { year: 99 });
        expect(year99.appliedEventIds).toEqual(['event:a-foundation']);
        expect([...year99.ownership.ownerIndexByCell.slice(10, 15)]).toEqual([1, 1, 1, 0, 0]);

        const year100 = replayTerritoryHistory(countries, events, { year: 100 });
        expect(year100.appliedEventIds).toEqual(['event:a-foundation', 'event:a-same-year-first', 'event:b-late']);
        expect([...year100.ownership.ownerIndexByCell.slice(10, 15)]).toEqual([1, 2, 2, 1, 1]);

        const year200 = replayTerritoryHistory(countries, events, { year: 200 });
        expect(year200.ownership.ownerIndexByCell[10]).toBe(0);
    });

    it('locates the exact state after an event among same-year events', () => {
        const atFirst = replayTerritoryOwnershipAtEvent(countries, events, 'event:a-same-year-first');
        expect([...atFirst.ownerIndexByCell.slice(10, 15)]).toEqual([1, 1, 1, 1, 1]);
        const atSecond = replayTerritoryOwnershipAtEvent(countries, events, 'event:b-late');
        expect([...atSecond.ownerIndexByCell.slice(10, 15)]).toEqual([1, 2, 2, 1, 1]);
        expect(() => replayTerritoryOwnershipAtEvent(countries, events, 'event:missing')).toThrow('不存在');
    });

    it('reports only effective cell changes for later highlighting', () => {
        const history = replayTerritoryHistory(countries, [
            event('event:first', 0, 0, 'country:a', 10, 3),
            event('event:repeat', 1, 0, 'country:a', 11, 3),
        ], { year: 1 });
        expect([...history.deltas[0]!.changedCells]).toEqual([10, 11, 12]);
        expect([...history.deltas[1]!.changedCells]).toEqual([13]);
    });
});
