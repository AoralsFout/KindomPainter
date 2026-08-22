import { describe, expect, it } from 'vitest';
import { UNCLAIMED_COUNTRY_ID } from '@/domain/identity';
import { decodeTerritoryCellSet } from './cellSet';
import {
    TERRITORY_GRID_CELL_COUNT,
    TERRITORY_GRID_HEIGHT,
    TERRITORY_GRID_WIDTH,
} from './gridConfig';
import { territoryCellCenterPoint, territoryCellIndex } from './gridCoordinates';
import type { TerritoryLandMask } from './landMask';
import { calculateNewCountryCandidate } from './newCountryCandidate';
import {
    createInitialTerritoryOwnershipGrid,
    createTerritoryOwnershipGrid,
    UNCLAIMED_OWNER_INDEX,
    type TerritoryOwnershipGrid,
} from './ownershipGrid';

const EXISTING_COUNTRY_ID = 'country:existing';

function fullLandMask(waterCells: readonly number[] = []): TerritoryLandMask {
    const bits = new Uint8Array(Math.ceil(TERRITORY_GRID_CELL_COUNT / 8)).fill(0xff);
    for (const cellIndex of waterCells) {
        const byteIndex = cellIndex >>> 3;
        bits[byteIndex] = bits[byteIndex]! & ~(1 << (cellIndex & 7));
    }
    return {
        width: TERRITORY_GRID_WIDTH,
        height: TERRITORY_GRID_HEIGHT,
        cellCount: TERRITORY_GRID_CELL_COUNT,
        bits,
        landCellCount: TERRITORY_GRID_CELL_COUNT - waterCells.length,
    };
}

function ownershipWithClaimedCells(claimedCells: readonly number[]): TerritoryOwnershipGrid {
    const owners = new Uint32Array(TERRITORY_GRID_CELL_COUNT);
    for (const cellIndex of claimedCells) owners[cellIndex] = 1;
    return createTerritoryOwnershipGrid(
        [UNCLAIMED_COUNTRY_ID, EXISTING_COUNTRY_ID],
        owners,
    );
}

function rectangleStroke(left = 100, bottom = 100, right = 140, top = 140) {
    const first = territoryCellCenterPoint(left, bottom);
    return [
        first,
        territoryCellCenterPoint(right, bottom),
        territoryCellCenterPoint(right, top),
        territoryCellCenterPoint(left, top),
        first,
    ];
}

function rectangleCells(left: number, bottom: number, right: number, top: number): number[] {
    const cells: number[] = [];
    for (let row = bottom; row <= top; row++) {
        for (let column = left; column <= right; column++) {
            cells.push(territoryCellIndex(column, row));
        }
    }
    return cells;
}

describe('new country territory candidate', () => {
    it('creates a canonical land-only candidate inside the initial unclaimed world', () => {
        const landMask = fullLandMask();
        const ownership = createInitialTerritoryOwnershipGrid();
        const startedAt = performance.now();
        const result = calculateNewCountryCandidate({
            landMask,
            ownership,
            stroke: rectangleStroke(),
        });
        const elapsedMs = performance.now() - startedAt;

        expect(result.status).toBe('valid');
        if (result.status !== 'valid') return;
        expect(result.sourceComponentId).toBe(`component:${UNCLAIMED_COUNTRY_ID}:0`);
        expect(result.sourceComponentCellCount).toBe(TERRITORY_GRID_CELL_COUNT);
        expect(result.cells.length).toBeGreaterThan(1_500);
        expect(result.landCellCount).toBe(result.cells.length);
        expect(result.waterCellCount).toBe(0);
        expect(decodeTerritoryCellSet(result.affectedCells)).toEqual(result.cells);
        for (const cellIndex of result.cells) {
            expect(ownership.ownerIndexByCell[cellIndex]).toBe(UNCLAIMED_OWNER_INDEX);
            expect(landMask.bits[cellIndex >>> 3]! & (1 << (cellIndex & 7))).not.toBe(0);
        }
        expect(elapsedMs).toBeLessThan(2_000);
    });

    it('still creates a country later when existing countries remain outside the loop', () => {
        const existingCells = [
            territoryCellIndex(500, 500),
            territoryCellIndex(501, 500),
            territoryCellIndex(500, 501),
        ];
        const result = calculateNewCountryCandidate({
            landMask: fullLandMask(),
            ownership: ownershipWithClaimedCells(existingCells),
            stroke: rectangleStroke(),
        });

        expect(result.status).toBe('valid');
        if (result.status !== 'valid') return;
        expect(result.sourceComponentCellCount).toBe(TERRITORY_GRID_CELL_COUNT - existingCells.length);
        expect(result.cells.every((cellIndex) => !existingCells.includes(cellIndex))).toBe(true);
    });

    it('allows water endpoints and includes enclosed water in the candidate', () => {
        const start = territoryCellIndex(100, 100);
        const end = territoryCellIndex(100, 101);
        const nearClosed = [
            territoryCellCenterPoint(100, 100),
            territoryCellCenterPoint(140, 100),
            territoryCellCenterPoint(140, 140),
            territoryCellCenterPoint(100, 140),
            territoryCellCenterPoint(100, 101),
        ];

        const result = calculateNewCountryCandidate({
            landMask: fullLandMask([start, end, territoryCellIndex(120, 120)]),
            ownership: createInitialTerritoryOwnershipGrid(),
            stroke: nearClosed,
        });

        expect(result.status).toBe('valid');
        if (result.status !== 'valid') return;
        expect(result.waterCellCount).toBe(3);
        expect(result.landCellCount + result.waterCellCount).toBe(result.cells.length);
    });

    it('rejects start and end points owned by an existing country separately', () => {
        const start = territoryCellIndex(100, 100);
        const end = territoryCellIndex(100, 101);
        const nearClosed = [
            territoryCellCenterPoint(100, 100),
            territoryCellCenterPoint(140, 100),
            territoryCellCenterPoint(140, 140),
            territoryCellCenterPoint(100, 140),
            territoryCellCenterPoint(100, 101),
        ];

        expect(calculateNewCountryCandidate({
            landMask: fullLandMask([start]),
            ownership: ownershipWithClaimedCells([start]),
            stroke: nearClosed,
        })).toEqual({ status: 'invalid', reason: 'start-not-unclaimed' });
        expect(calculateNewCountryCandidate({
            landMask: fullLandMask([end]),
            ownership: ownershipWithClaimedCells([end]),
            stroke: nearClosed,
        })).toEqual({ status: 'invalid', reason: 'end-not-unclaimed' });
    });

    it('rejects endpoints from different unclaimed water-land components before closing', () => {
        const first = territoryCellIndex(500, 100);
        const second = territoryCellIndex(520, 100);
        const claimedWall = Array.from(
            { length: TERRITORY_GRID_HEIGHT },
            (_, row) => territoryCellIndex(512, row),
        );
        const result = calculateNewCountryCandidate({
            landMask: fullLandMask(),
            ownership: ownershipWithClaimedCells(claimedWall),
            stroke: [
                territoryCellCenterPoint(500, 100),
                territoryCellCenterPoint(510, 110),
                territoryCellCenterPoint(520, 100),
            ],
        });

        expect(result).toEqual({ status: 'invalid', reason: 'different-unclaimed-components' });
    });

    it('allows a stroke to cross unclaimed water and rejects claimed water territory', () => {
        const crossedCell = territoryCellIndex(120, 100);
        const waterResult = calculateNewCountryCandidate({
            landMask: fullLandMask([crossedCell]),
            ownership: createInitialTerritoryOwnershipGrid(),
            stroke: rectangleStroke(),
        });
        expect(waterResult.status).toBe('valid');
        if (waterResult.status === 'valid') expect(waterResult.waterCellCount).toBe(1);
        expect(calculateNewCountryCandidate({
            landMask: fullLandMask([crossedCell]),
            ownership: ownershipWithClaimedCells([crossedCell]),
            stroke: rectangleStroke(),
        })).toEqual({ status: 'invalid', reason: 'stroke-crosses-claimed-territory' });
    });

    it('rejects a loop that surrounds an existing country instead of overwriting it', () => {
        const claimedInside = territoryCellIndex(120, 120);
        const result = calculateNewCountryCandidate({
            landMask: fullLandMask([claimedInside]),
            ownership: ownershipWithClaimedCells([claimedInside]),
            stroke: rectangleStroke(),
        });

        expect(result).toEqual({ status: 'invalid', reason: 'encloses-non-source-territory' });
    });

    it('distinguishes map bounds, distant endpoints and degenerate strokes', () => {
        expect(calculateNewCountryCandidate({
            landMask: fullLandMask(),
            ownership: createInitialTerritoryOwnershipGrid(),
            stroke: [{ u: -0.1, v: 0.5 }, { u: 0.5, v: 0.6 }, { u: 0.5, v: 0.5 }],
        })).toEqual({ status: 'invalid', reason: 'start-outside-map' });
        expect(calculateNewCountryCandidate({
            landMask: fullLandMask(),
            ownership: createInitialTerritoryOwnershipGrid(),
            stroke: [{ u: 0.5, v: 0.5 }, { u: 0.6, v: 0.6 }, { u: 1.1, v: 0.5 }],
        })).toEqual({ status: 'invalid', reason: 'end-outside-map' });
        expect(calculateNewCountryCandidate({
            landMask: fullLandMask(),
            ownership: createInitialTerritoryOwnershipGrid(),
            stroke: [{ u: 0.5, v: 0.5 }, { u: 0.5, v: -0.1 }, { u: 0.5, v: 0.5 }],
        })).toEqual({ status: 'invalid', reason: 'stroke-outside-map' });
        expect(calculateNewCountryCandidate({
            landMask: fullLandMask(),
            ownership: createInitialTerritoryOwnershipGrid(),
            stroke: rectangleStroke(100, 100, 200, 200).slice(0, -1),
        })).toEqual({ status: 'invalid', reason: 'endpoints-too-far' });
        const first = territoryCellCenterPoint(100, 100);
        expect(calculateNewCountryCandidate({
            landMask: fullLandMask(),
            ownership: createInitialTerritoryOwnershipGrid(),
            stroke: [first, territoryCellCenterPoint(101, 100), first],
        })).toEqual({ status: 'invalid', reason: 'degenerate-stroke' });
    });

    it('distinguishes a trace with no interior from a pure-water founding area', () => {
        const first = territoryCellCenterPoint(100, 100);
        const noInterior = calculateNewCountryCandidate({
            landMask: fullLandMask(),
            ownership: createInitialTerritoryOwnershipGrid(),
            stroke: [
                first,
                territoryCellCenterPoint(101, 100),
                territoryCellCenterPoint(100, 101),
                first,
            ],
        });

        expect(noInterior).toEqual({ status: 'invalid', reason: 'no-enclosed-territory' });

        const pureWater = calculateNewCountryCandidate({
            landMask: fullLandMask(rectangleCells(100, 100, 140, 140)),
            ownership: createInitialTerritoryOwnershipGrid(),
            stroke: rectangleStroke(),
        });
        expect(pureWater).toEqual({ status: 'invalid', reason: 'no-land-in-enclosure' });
    });
});
