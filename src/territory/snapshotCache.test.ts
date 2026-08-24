import { describe, expect, it } from 'vitest';
import type { Country, TimelineEvent } from '@/domain/model';
import { encodeTerritoryCellSet } from './cellSet';
import { replayTerritoryOwnershipAtCursor } from './ownershipReplay';
import { TerritorySnapshotCache } from './snapshotCache';

const countries: Country[] = [
    { id: 'country:a', name: '甲国', color: '#0072B2' },
    { id: 'country:b', name: '乙国', color: '#D55E00' },
];
const event = (id: string, year: number, targetCountryId: string, cells: number[]): TimelineEvent => ({
    id,
    at: { year },
    order: 0,
    title: id,
    tags: [],
    relatedCountryIds: [],
    changes: [{
        type: 'territory-overlay', targetCountryId, sourceComponentId: 'source', stroke: [], affectedCells: encodeTerritoryCellSet(cells),
    }],
});

describe('territory snapshot cache', () => {
    it('matches uncached replay for year-end and exact-event cursors', () => {
        const events = [event('event:a', 10, 'country:a', [1, 2]), event('event:b', 10, 'country:b', [2, 3])];
        const cache = new TerritorySnapshotCache(1);

        const exact = cache.replay('project/branch', countries, events, { year: 10 }, 'event:a');
        const yearEnd = cache.replay('project/branch', countries, events, { year: 10 });

        expect(exact.ownerIndexByCell).toEqual(
            replayTerritoryOwnershipAtCursor(countries, events, { year: 10 }, 'event:a').ownerIndexByCell,
        );
        expect(yearEnd.ownerIndexByCell).toEqual(
            replayTerritoryOwnershipAtCursor(countries, events, { year: 10 }, null).ownerIndexByCell,
        );
        expect(cache.stats().cacheHits).toBeGreaterThan(0);
    }, 10_000);

    it('retains common-prefix snapshots and discards divergent future snapshots', () => {
        const first = event('event:a', 1, 'country:a', [5]);
        const oldFuture = event('event:old', 2, 'country:a', [6]);
        const newFuture = event('event:new', 2, 'country:b', [6]);
        const cache = new TerritorySnapshotCache(1);
        cache.replay('scope', countries, [first, oldFuture], { year: 2 });
        const before = cache.stats().snapshotCount;

        const result = cache.replay('scope', countries, [first, newFuture], { year: 2 });

        expect(result.ownerIndexByCell[5]).toBe(1);
        expect(result.ownerIndexByCell[6]).toBe(2);
        expect(cache.stats().snapshotCount).toBeLessThanOrEqual(before);
        cache.invalidateScope('scope');
        expect(cache.stats().scopeCount).toBe(0);
    });
});
