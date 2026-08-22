import { describe, expect, it } from 'vitest';
import type { Country, TimelineEvent } from '@/domain/model';
import { territoryOwnerIdAt } from './ownershipGrid';
import { replayTerritoryOwnership } from './ownershipReplay';

const COUNTRIES: Country[] = [
    { id: 'country:alpha', name: '甲国', color: '#0072B2' },
    { id: 'country:beta', name: '乙国', color: '#D55E00' },
];

function overlayEvent(
    id: string,
    year: number,
    order: number,
    targetCountryId: string,
    start: number,
    length: number,
): TimelineEvent {
    return {
        id,
        at: { year },
        order,
        title: id,
        tags: [],
        relatedCountryIds: targetCountryId === 'country:unclaimed' ? [] : [targetCountryId],
        changes: [{
            type: 'territory-overlay',
            targetCountryId,
            sourceComponentId: 'component:test',
            stroke: [{ u: 0.1, v: 0.1 }],
            affectedCells: { encoding: 'rle-v1', runs: [{ start, length }] },
        }],
    };
}

describe('territory ownership replay', () => {
    it('starts every cell as unclaimed when there are no visible overlays', () => {
        const grid = replayTerritoryOwnership(COUNTRIES, [], { year: 100 });

        expect(grid.ownerIds).toEqual(['country:unclaimed', 'country:alpha', 'country:beta']);
        expect(territoryOwnerIdAt(grid, 0)).toBe('country:unclaimed');
    });

    it('applies overlays by date, order, and later overwrite semantics', () => {
        const events = [
            overlayEvent('event:future', 20, 0, 'country:beta', 0, 4),
            overlayEvent('event:second', 10, 1, 'country:beta', 2, 3),
            overlayEvent('event:first', 10, 0, 'country:alpha', 0, 4),
        ];
        const grid = replayTerritoryOwnership(COUNTRIES, events, { year: 10 });

        expect([0, 1].map((cell) => territoryOwnerIdAt(grid, cell))).toEqual([
            'country:alpha',
            'country:alpha',
        ]);
        expect([2, 3, 4].map((cell) => territoryOwnerIdAt(grid, cell))).toEqual([
            'country:beta',
            'country:beta',
            'country:beta',
        ]);
    });

    it('supports later overlays back to unclaimed land', () => {
        const grid = replayTerritoryOwnership(COUNTRIES, [
            overlayEvent('event:claim', 1, 0, 'country:alpha', 10, 2),
            overlayEvent('event:release', 2, 0, 'country:unclaimed', 11, 1),
        ], { year: 2 });

        expect(territoryOwnerIdAt(grid, 10)).toBe('country:alpha');
        expect(territoryOwnerIdAt(grid, 11)).toBe('country:unclaimed');
    });

    it('rejects overlays that reference a missing country', () => {
        expect(() => replayTerritoryOwnership(COUNTRIES, [
            overlayEvent('event:bad', 1, 0, 'country:missing', 0, 1),
        ], { year: 1 })).toThrow('不存在的国家');
    });
});
