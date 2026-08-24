import { describe, expect, it } from 'vitest';
import { UNCLAIMED_COUNTRY_ID } from '@/domain/identity';
import { TERRITORY_GRID_CELL_COUNT } from './gridConfig';
import { normalizedPointToTerritoryCellIndex, territoryCellIndex } from './gridCoordinates';
import { createTerritoryOwnershipGrid } from './ownershipGrid';
import {
    calculateCountryLabelPlacements,
    filterCountryLabelPlacements,
    type CountryLabelPlacement,
} from './countryLabelPlacement';

describe('country label placement', () => {
    it('prioritizes large territories and removes padded label collisions by density', () => {
        const placement = (
            countryId: string,
            cellCount: number,
            minU: number,
            maxU: number,
        ): CountryLabelPlacement => ({
            countryId, name: countryId, color: '#0072B2', cellCount,
            point: { u: (minU + maxU) / 2, v: 0.5 },
            bounds: { minU, maxU, minV: 0.4, maxV: 0.6 },
        });
        const placements = [
            placement('large', 1000, 0.1, 0.3),
            placement('neighbor', 500, 0.301, 0.45),
            placement('small', 10, 0.7, 0.75),
        ];

        expect(filterCountryLabelPlacements(placements, 'low').map((item) => item.countryId))
            .toEqual(['large']);
        expect(filterCountryLabelPlacements(placements, 'standard').map((item) => item.countryId))
            .toEqual(['large']);
        expect(filterCountryLabelPlacements(placements, 'high').map((item) => item.countryId))
            .toEqual(['large', 'small']);
    });

    it('returns an owned rectangle for every country with territory', () => {
        const owners = new Uint32Array(TERRITORY_GRID_CELL_COUNT);
        for (const cell of [territoryCellIndex(10, 10), territoryCellIndex(11, 10), territoryCellIndex(30, 30)]) owners[cell] = 1;
        owners[territoryCellIndex(100, 100)] = 2;
        const ownership = createTerritoryOwnershipGrid([UNCLAIMED_COUNTRY_ID, 'country:a', 'country:b'], owners);
        const placements = calculateCountryLabelPlacements(ownership, [
            { id: 'country:a', name: '甲国', color: '#0072B2' },
            { id: 'country:b', name: '乙国', color: '#D55E00' },
            { id: 'country:none', name: '无领土国', color: '#009E73' },
        ]);
        expect(placements.map((item) => item.countryId)).toEqual(['country:a', 'country:b']);
        for (const placement of placements) {
            const cell = normalizedPointToTerritoryCellIndex(placement.point)!;
            expect(ownership.ownerIds[ownership.ownerIndexByCell[cell]!]).toBe(placement.countryId);
            const minColumn = Math.round(placement.bounds.minU * ownership.width);
            const maxColumn = Math.round(placement.bounds.maxU * ownership.width) - 1;
            const minRow = Math.round(placement.bounds.minV * ownership.height);
            const maxRow = Math.round(placement.bounds.maxV * ownership.height) - 1;
            for (let row = minRow; row <= maxRow; row++) {
                for (let column = minColumn; column <= maxColumn; column++) {
                    const ownerIndex = ownership.ownerIndexByCell[territoryCellIndex(column, row)]!;
                    expect(ownership.ownerIds[ownerIndex]).toBe(placement.countryId);
                }
            }
        }
    });

    it('chooses a wide safe region for a long name without crossing a territory hole', () => {
        const owners = new Uint32Array(TERRITORY_GRID_CELL_COUNT);
        for (let row = 50; row < 57; row++) {
            for (let column = 50; column < 66; column++) owners[territoryCellIndex(column, row)] = 1;
        }
        for (let row = 52; row < 55; row++) {
            for (let column = 56; column < 60; column++) owners[territoryCellIndex(column, row)] = 0;
        }
        const ownership = createTerritoryOwnershipGrid([UNCLAIMED_COUNTRY_ID, 'country:a'], owners);

        const [placement] = calculateCountryLabelPlacements(ownership, [
            { id: 'country:a', name: '绵延不绝的北境联邦', color: '#0072B2' },
        ]);

        expect(placement).toBeDefined();
        expect(placement!.bounds.maxU - placement!.bounds.minU)
            .toBeGreaterThan(placement!.bounds.maxV - placement!.bounds.minV);
        const hole = territoryCellIndex(57, 53);
        const holePoint = {
            u: ((hole % ownership.width) + 0.5) / ownership.width,
            v: (Math.floor(hole / ownership.width) + 0.5) / ownership.height,
        };
        expect(holePoint.u >= placement!.bounds.minU && holePoint.u <= placement!.bounds.maxU
            && holePoint.v >= placement!.bounds.minV && holePoint.v <= placement!.bounds.maxV).toBe(false);
    });
});
