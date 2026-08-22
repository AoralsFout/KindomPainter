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

function sparseLandMask(landCells: readonly number[]): TerritoryLandMask {
    const bits = new Uint8Array(Math.ceil(TERRITORY_GRID_CELL_COUNT / 8));
    for (const cellIndex of landCells) {
        bits[cellIndex >>> 3] = bits[cellIndex >>> 3]! | (1 << (cellIndex & 7));
    }
    return {
        width: TERRITORY_GRID_WIDTH,
        height: TERRITORY_GRID_HEIGHT,
        cellCount: TERRITORY_GRID_CELL_COUNT,
        bits,
        landCellCount: landCells.length,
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

    it('rejects start and end points on water with separate reasons', () => {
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
            ownership: createInitialTerritoryOwnershipGrid(),
            stroke: nearClosed,
        })).toEqual({ status: 'invalid', reason: 'start-on-water' });
        expect(calculateNewCountryCandidate({
            landMask: fullLandMask([end]),
            ownership: createInitialTerritoryOwnershipGrid(),
            stroke: nearClosed,
        })).toEqual({ status: 'invalid', reason: 'end-on-water' });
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
            landMask: fullLandMask(),
            ownership: ownershipWithClaimedCells([start]),
            stroke: nearClosed,
        })).toEqual({ status: 'invalid', reason: 'start-not-unclaimed' });
        expect(calculateNewCountryCandidate({
            landMask: fullLandMask(),
            ownership: ownershipWithClaimedCells([end]),
            stroke: nearClosed,
        })).toEqual({ status: 'invalid', reason: 'end-not-unclaimed' });
    });

    it('rejects endpoints from different unclaimed land components before closing', () => {
        const first = territoryCellIndex(100, 100);
        const second = territoryCellIndex(104, 100);
        const result = calculateNewCountryCandidate({
            landMask: sparseLandMask([first, second]),
            ownership: createInitialTerritoryOwnershipGrid(),
            stroke: [
                territoryCellCenterPoint(100, 100),
                territoryCellCenterPoint(102, 102),
                territoryCellCenterPoint(104, 100),
            ],
        });

        expect(result).toEqual({ status: 'invalid', reason: 'different-unclaimed-components' });
    });

    it('distinguishes a stroke crossing water from crossing claimed land', () => {
        const crossedCell = territoryCellIndex(120, 100);
        expect(calculateNewCountryCandidate({
            landMask: fullLandMask([crossedCell]),
            ownership: createInitialTerritoryOwnershipGrid(),
            stroke: rectangleStroke(),
        })).toEqual({ status: 'invalid', reason: 'stroke-crosses-water' });
        expect(calculateNewCountryCandidate({
            landMask: fullLandMask(),
            ownership: ownershipWithClaimedCells([crossedCell]),
            stroke: rectangleStroke(),
        })).toEqual({ status: 'invalid', reason: 'stroke-crosses-claimed-land' });
    });

    it('rejects a loop that surrounds an existing country instead of overwriting it', () => {
        const claimedInside = territoryCellIndex(120, 120);
        const result = calculateNewCountryCandidate({
            landMask: fullLandMask(),
            ownership: ownershipWithClaimedCells([claimedInside]),
            stroke: rectangleStroke(),
        });

        expect(result).toEqual({ status: 'invalid', reason: 'encloses-non-source-land' });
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

    it('rejects a tiny closed trace that has no interior land cell', () => {
        const first = territoryCellCenterPoint(100, 100);
        const result = calculateNewCountryCandidate({
            landMask: fullLandMask(),
            ownership: createInitialTerritoryOwnershipGrid(),
            stroke: [
                first,
                territoryCellCenterPoint(101, 100),
                territoryCellCenterPoint(100, 101),
                first,
            ],
        });

        expect(result).toEqual({ status: 'invalid', reason: 'no-enclosed-land' });
    });
});
