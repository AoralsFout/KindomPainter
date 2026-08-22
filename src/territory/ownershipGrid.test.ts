import { describe, expect, it } from 'vitest';
import { UNCLAIMED_COUNTRY_ID } from '@/domain/identity';
import { TERRITORY_GRID_CELL_COUNT } from './gridConfig';
import {
    createInitialTerritoryOwnershipGrid,
    createTerritoryOwnershipGrid,
    isTerritoryCellUnclaimed,
    territoryOwnerIdAt,
} from './ownershipGrid';

describe('territory ownership grid', () => {
    it('starts every cell at the reserved unclaimed owner index', () => {
        const grid = createInitialTerritoryOwnershipGrid();

        expect(grid.ownerIds).toEqual([UNCLAIMED_COUNTRY_ID]);
        expect(grid.ownerIndexByCell).toHaveLength(TERRITORY_GRID_CELL_COUNT);
        expect(isTerritoryCellUnclaimed(grid, 0)).toBe(true);
        expect(territoryOwnerIdAt(grid, TERRITORY_GRID_CELL_COUNT - 1))
            .toBe(UNCLAIMED_COUNTRY_ID);
    });

    it('maps compact integer cells back to project country IDs', () => {
        const owners = new Uint32Array(TERRITORY_GRID_CELL_COUNT);
        owners[42] = 1;
        const grid = createTerritoryOwnershipGrid(
            [UNCLAIMED_COUNTRY_ID, 'country:existing'],
            owners,
        );

        expect(territoryOwnerIdAt(grid, 42)).toBe('country:existing');
        expect(isTerritoryCellUnclaimed(grid, 42)).toBe(false);
        expect(isTerritoryCellUnclaimed(grid, 41)).toBe(true);
    });

    it('rejects invalid reserved IDs, owner indices and cell indices', () => {
        expect(() => createTerritoryOwnershipGrid(
            ['country:not-unclaimed'],
            new Uint32Array(TERRITORY_GRID_CELL_COUNT),
        )).toThrow('索引 0');
        const invalidOwners = new Uint32Array(TERRITORY_GRID_CELL_COUNT);
        invalidOwners[0] = 2;
        expect(() => createTerritoryOwnershipGrid(
            [UNCLAIMED_COUNTRY_ID, 'country:only'],
            invalidOwners,
        )).toThrow('索引不存在');
        expect(() => territoryOwnerIdAt(createInitialTerritoryOwnershipGrid(), -1))
            .toThrow(RangeError);
    });
});
