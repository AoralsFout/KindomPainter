import { describe, expect, it } from 'vitest';
import { UNCLAIMED_COUNTRY_ID } from '@/domain/identity';
import { TERRITORY_GRID_CELL_COUNT } from './gridConfig';
import { normalizedPointToTerritoryCellIndex, territoryCellIndex } from './gridCoordinates';
import { createTerritoryOwnershipGrid } from './ownershipGrid';
import { calculateCountryLabelPlacements } from './countryLabelPlacement';

describe('country label placement', () => {
    it('anchors each label to an actually owned cell near its centroid', () => {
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
        }
    });
});
