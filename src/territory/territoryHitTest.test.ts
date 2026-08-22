import { describe, expect, it } from 'vitest';
import { UNCLAIMED_COUNTRY_ID } from '@/domain/identity';
import { TERRITORY_GRID_CELL_COUNT } from './gridConfig';
import { createTerritoryOwnershipGrid } from './ownershipGrid';
import { territoryCellCenterPoint, territoryCellIndex } from './gridCoordinates';
import { territoryOwnerAtPoint } from './territoryHitTest';

describe('territory hit test', () => {
    it('resolves countries, unclaimed cells and map exterior', () => {
        const owners = new Uint32Array(TERRITORY_GRID_CELL_COUNT);
        owners[territoryCellIndex(20, 30)] = 1;
        const ownership = createTerritoryOwnershipGrid([UNCLAIMED_COUNTRY_ID, 'country:a'], owners);
        expect(territoryOwnerAtPoint(ownership, territoryCellCenterPoint(20, 30))).toBe('country:a');
        expect(territoryOwnerAtPoint(ownership, territoryCellCenterPoint(21, 30))).toBe(UNCLAIMED_COUNTRY_ID);
        expect(territoryOwnerAtPoint(ownership, { u: -0.1, v: 0.5 })).toBeNull();
    });
});
