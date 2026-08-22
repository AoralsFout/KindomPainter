import { describe, expect, it } from 'vitest';
import { UNCLAIMED_COUNTRY_ID } from '@/domain/identity';
import { TERRITORY_GRID_CELL_COUNT, TERRITORY_GRID_HEIGHT, TERRITORY_GRID_WIDTH } from './gridConfig';
import { territoryCellCenterPoint, territoryCellIndex } from './gridCoordinates';
import type { TerritoryLandMask } from './landMask';
import { createTerritoryOwnershipGrid } from './ownershipGrid';
import { calculateTerritoryOverlayCandidate } from './overlayCandidate';

function fullLandMask(): TerritoryLandMask {
    const bits = new Uint8Array(Math.ceil(TERRITORY_GRID_CELL_COUNT / 8));
    bits.fill(0xff);
    const excess = bits.length * 8 - TERRITORY_GRID_CELL_COUNT;
    if (excess > 0) bits[bits.length - 1] = (1 << (8 - excess)) - 1;
    return {
        width: TERRITORY_GRID_WIDTH,
        height: TERRITORY_GRID_HEIGHT,
        cellCount: TERRITORY_GRID_CELL_COUNT,
        landCellCount: TERRITORY_GRID_CELL_COUNT,
        bits,
    };
}

function rectangleCells(minX: number, maxX: number, minY: number, maxY: number): number[] {
    const cells: number[] = [];
    for (let row = minY; row <= maxY; row++) {
        for (let column = minX; column <= maxX; column++) cells.push(territoryCellIndex(column, row));
    }
    return cells;
}

function scenario() {
    const owners = new Uint32Array(TERRITORY_GRID_CELL_COUNT);
    for (const cell of rectangleCells(100, 200, 90, 110)) owners[cell] = 1;
    for (const cell of rectangleCells(140, 160, 125, 140)) owners[cell] = 2;
    return createTerritoryOwnershipGrid(
        [UNCLAIMED_COUNTRY_ID, 'country:a', 'country:b'],
        owners,
    );
}

const expansionStroke = [
    territoryCellCenterPoint(120, 110),
    territoryCellCenterPoint(120, 160),
    territoryCellCenterPoint(180, 160),
    territoryCellCenterPoint(180, 110),
];

describe('territory overlay candidate', () => {
    it('encloses with the original border and reports every overwritten owner', () => {
        const result = calculateTerritoryOverlayCandidate({
            landMask: fullLandMask(), ownership: scenario(), targetCountryId: 'country:a', stroke: expansionStroke,
        });
        expect(result.status).toBe('valid');
        if (result.status !== 'valid') return;
        expect(result.cells.length).toBeGreaterThan(2_000);
        expect(result.landCellCount).toBe(result.cells.length);
        expect(result.waterCellCount).toBe(0);
        expect(result.affectedOwners.map((owner) => owner.countryId)).toEqual([
            UNCLAIMED_COUNTRY_ID,
            'country:b',
        ]);
        expect(result.affectedOwners.find((owner) => owner.countryId === 'country:b')?.cellCount)
            .toBe(21 * 16);
        expect(result.sourceComponentId).toContain('component:country:a:');
    });

    it('does not mutate current ownership while preparing a preview', () => {
        const ownership = scenario();
        const before = ownership.ownerIndexByCell.slice();
        calculateTerritoryOverlayCandidate({
            landMask: fullLandMask(), ownership, targetCountryId: 'country:a', stroke: expansionStroke,
        });
        expect(ownership.ownerIndexByCell).toEqual(before);
    });

    it('explains invalid strokes that never leave the source territory', () => {
        const result = calculateTerritoryOverlayCandidate({
            landMask: fullLandMask(),
            ownership: scenario(),
            targetCountryId: 'country:a',
            stroke: [territoryCellCenterPoint(120, 100), territoryCellCenterPoint(180, 100)],
        });
        expect(result).toEqual({ status: 'invalid', reason: 'stroke-does-not-leave-source-component' });
    });
});
