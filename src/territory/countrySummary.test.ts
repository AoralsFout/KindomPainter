import { describe, expect, it } from 'vitest';
import type { Country, TimelineEvent } from '@/domain/model';
import {
    TERRITORY_GRID_CELL_COUNT,
} from './gridConfig';
import { findCountryFoundationDate, summarizeCountryTerritories } from './countrySummary';

const COUNTRIES: Country[] = [
    { id: 'country:a', name: '甲国', color: '#0072B2' },
    { id: 'country:b', name: '乙国', color: '#D55E00' },
];

function event(
    id: string,
    year: number,
    order: number,
    targetCountryId: string,
    start: number,
    length: number,
    foundation = false,
): TimelineEvent {
    return {
        id,
        at: { year },
        order,
        title: id,
        tags: foundation ? ['建国'] : [],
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

function landBits(cells: readonly number[]): Uint8Array {
    const bits = new Uint8Array(Math.ceil(TERRITORY_GRID_CELL_COUNT / 8));
    for (const cell of cells) bits[cell >>> 3] = bits[cell >>> 3]! | (1 << (cell & 7));
    return bits;
}

describe('country inspector summary', () => {
    it('finds the stable foundation date regardless of input event order', () => {
        const events = [
            event('event:later', 30, 0, 'country:a', 10, 1),
            event('event:foundation', -12, 0, 'country:a', 0, 3, true),
        ];

        expect(findCountryFoundationDate('country:a', events)).toEqual({ year: -12 });
        expect(findCountryFoundationDate('country:b', events)).toBeNull();
    });

    it('reports current land, water, and total cells after overwrite replay', () => {
        const events = [
            event('event:a-foundation', 10, 0, 'country:a', 0, 4, true),
            event('event:b-foundation', 20, 0, 'country:b', 2, 3, true),
        ];
        const terrainLand = landBits([0, 2, 4]);

        expect(summarizeCountryTerritories(COUNTRIES, events, { year: 10 }, terrainLand))
            .toEqual([
                { countryId: 'country:a', landCellCount: 2, waterCellCount: 2, totalCellCount: 4 },
                { countryId: 'country:b', landCellCount: 0, waterCellCount: 0, totalCellCount: 0 },
            ]);
        expect(summarizeCountryTerritories(COUNTRIES, events, { year: 20 }, terrainLand))
            .toEqual([
                { countryId: 'country:a', landCellCount: 1, waterCellCount: 1, totalCellCount: 2 },
                { countryId: 'country:b', landCellCount: 2, waterCellCount: 1, totalCellCount: 3 },
            ]);
    });

    it('rejects a terrain classification bitmap with the wrong dimensions', () => {
        expect(() => summarizeCountryTerritories(COUNTRIES, [], { year: 0 }, new Uint8Array(1)))
            .toThrow('固定领土格网');
    });
});
