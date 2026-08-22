import { describe, expect, it } from 'vitest';
import { UNCLAIMED_COUNTRY_ID } from '@/domain/identity';
import { TERRITORY_GRID_CELL_COUNT, TERRITORY_GRID_HEIGHT, TERRITORY_GRID_WIDTH } from './gridConfig';
import { territoryCellCenterPoint, territoryCellIndex } from './gridCoordinates';
import type { TerritoryLandMask } from './landMask';
import { createTerritoryOwnershipGrid } from './ownershipGrid';
import { calculateTerritoryOverlayCandidate } from './overlayCandidate';

function landMask(): TerritoryLandMask {
    const bits = new Uint8Array(Math.ceil(TERRITORY_GRID_CELL_COUNT / 8));
    bits.fill(0xff);
    return { width: TERRITORY_GRID_WIDTH, height: TERRITORY_GRID_HEIGHT, cellCount: TERRITORY_GRID_CELL_COUNT, landCellCount: TERRITORY_GRID_CELL_COUNT, bits };
}

describe('unclaimed territory overlay', () => {
    it('uses the surrounding unclaimed component to relinquish part of a country', () => {
        const owners = new Uint32Array(TERRITORY_GRID_CELL_COUNT);
        for (let row = 120; row <= 160; row++) {
            for (let column = 140; column <= 180; column++) owners[territoryCellIndex(column, row)] = 1;
        }
        const result = calculateTerritoryOverlayCandidate({
            landMask: landMask(),
            ownership: createTerritoryOwnershipGrid([UNCLAIMED_COUNTRY_ID, 'country:a'], owners),
            targetCountryId: UNCLAIMED_COUNTRY_ID,
            stroke: [
                territoryCellCenterPoint(139, 125),
                territoryCellCenterPoint(155, 145),
                territoryCellCenterPoint(181, 155),
            ],
        });

        expect(result.status).toBe('valid');
        if (result.status !== 'valid') return;
        expect(result.targetCountryId).toBe(UNCLAIMED_COUNTRY_ID);
        expect(result.cells.length).toBeGreaterThan(0);
        expect(result.cells.length).toBeLessThan(41 * 41);
        expect(result.affectedOwners).toEqual([{ countryId: 'country:a', cellCount: result.cells.length }]);
    });

    it('rejects a line that remains entirely in unclaimed territory', () => {
        const owners = new Uint32Array(TERRITORY_GRID_CELL_COUNT);
        const result = calculateTerritoryOverlayCandidate({
            landMask: landMask(),
            ownership: createTerritoryOwnershipGrid([UNCLAIMED_COUNTRY_ID], owners),
            targetCountryId: UNCLAIMED_COUNTRY_ID,
            stroke: [territoryCellCenterPoint(10, 10), territoryCellCenterPoint(30, 10)],
        });
        expect(result).toEqual({ status: 'invalid', reason: 'stroke-does-not-leave-source-component' });
    });
});
