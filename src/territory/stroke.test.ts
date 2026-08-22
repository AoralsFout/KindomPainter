import { describe, expect, it } from 'vitest';
import type { NormalizedPoint } from '@/domain/model';
import {
    TERRITORY_GRID_HEIGHT,
    TERRITORY_GRID_WIDTH,
} from './gridConfig';
import { territoryCellCenterPoint, territoryCellIndex } from './gridCoordinates';
import {
    isTerritoryBarrierCell,
    prepareTerritoryStroke,
    rasterizeTerritoryStroke,
    sampleTerritoryStroke,
    simplifyTerritoryStroke,
} from './stroke';

function gridDistance(first: NormalizedPoint, second: NormalizedPoint): number {
    return Math.hypot(
        (second.u - first.u) * TERRITORY_GRID_WIDTH,
        (second.v - first.v) * TERRITORY_GRID_HEIGHT,
    );
}

function pointToPolylineDistanceCells(
    point: NormalizedPoint,
    polyline: readonly NormalizedPoint[],
): number {
    let minimum = Number.POSITIVE_INFINITY;
    for (let index = 1; index < polyline.length; index++) {
        const start = polyline[index - 1]!;
        const end = polyline[index]!;
        const px = point.u * TERRITORY_GRID_WIDTH;
        const py = point.v * TERRITORY_GRID_HEIGHT;
        const sx = start.u * TERRITORY_GRID_WIDTH;
        const sy = start.v * TERRITORY_GRID_HEIGHT;
        const dx = (end.u - start.u) * TERRITORY_GRID_WIDTH;
        const dy = (end.v - start.v) * TERRITORY_GRID_HEIGHT;
        const squaredLength = dx * dx + dy * dy;
        const ratio = squaredLength === 0 ? 0 : Math.min(1, Math.max(0,
            ((px - sx) * dx + (py - sy) * dy) / squaredLength,
        ));
        minimum = Math.min(minimum, Math.hypot(px - (sx + ratio * dx), py - (sy + ratio * dy)));
    }
    return minimum;
}

function expectFourConnected(cells: Uint32Array): void {
    const remaining = new Set(cells);
    const first = cells[0];
    if (first === undefined) return;
    remaining.delete(first);
    const queue = [first];
    for (let head = 0; head < queue.length; head++) {
        const cellIndex = queue[head]!;
        const column = cellIndex % TERRITORY_GRID_WIDTH;
        const neighbors = [
            column > 0 ? cellIndex - 1 : -1,
            column + 1 < TERRITORY_GRID_WIDTH ? cellIndex + 1 : -1,
            cellIndex >= TERRITORY_GRID_WIDTH ? cellIndex - TERRITORY_GRID_WIDTH : -1,
            cellIndex + TERRITORY_GRID_WIDTH < TERRITORY_GRID_WIDTH * TERRITORY_GRID_HEIGHT
                ? cellIndex + TERRITORY_GRID_WIDTH
                : -1,
        ];
        for (const neighbor of neighbors) {
            if (!remaining.delete(neighbor)) continue;
            queue.push(neighbor);
        }
    }
    expect(remaining.size).toBe(0);
}

describe('territory stroke sampling', () => {
    it('fills a sparse high-speed drag with bounded grid-space spacing', () => {
        const raw = [{ u: 0, v: 0 }, { u: 1, v: 1 }];
        const maximumSpacing = 25;
        const sampled = sampleTerritoryStroke(raw, maximumSpacing);

        expect(sampled[0]).toEqual(raw[0]);
        expect(sampled.at(-1)).toEqual(raw[1]);
        expect(sampled.length).toBeGreaterThan(raw.length);
        for (let index = 1; index < sampled.length; index++) {
            expect(gridDistance(sampled[index - 1]!, sampled[index]!))
                .toBeLessThanOrEqual(maximumSpacing + 1e-10);
        }
        expect(raw).toEqual([{ u: 0, v: 0 }, { u: 1, v: 1 }]);
    });

    it('preserves every original corner while inserting samples', () => {
        const raw = [
            territoryCellCenterPoint(10, 10),
            territoryCellCenterPoint(20, 10),
            territoryCellCenterPoint(20, 20),
        ];
        const sampled = sampleTerritoryStroke(raw, 2);

        for (const point of raw) expect(sampled).toContainEqual(point);
    });
});

describe('territory stroke simplification', () => {
    it('removes redundant points while keeping the requested maximum error', () => {
        const points = Array.from({ length: 81 }, (_, index) => ({
            u: (100 + index) / TERRITORY_GRID_WIDTH,
            v: (200 + index * 0.08 + Math.sin(index) * 0.12) / TERRITORY_GRID_HEIGHT,
        }));
        const tolerance = 0.3;
        const simplified = simplifyTerritoryStroke(points, tolerance);

        expect(simplified.length).toBeLessThan(points.length / 3);
        expect(simplified[0]).toEqual(points[0]);
        expect(simplified.at(-1)).toEqual(points.at(-1));
        for (const point of points) {
            expect(pointToPolylineDistanceCells(point, simplified))
                .toBeLessThanOrEqual(tolerance + 1e-10);
        }
    });

    it('preserves a sharp corner and removes consecutive duplicates', () => {
        const corner = territoryCellCenterPoint(30, 40);
        const simplified = simplifyTerritoryStroke([
            territoryCellCenterPoint(10, 40),
            corner,
            corner,
            territoryCellCenterPoint(30, 60),
        ], 0.1);

        expect(simplified).toEqual([
            territoryCellCenterPoint(10, 40),
            corner,
            territoryCellCenterPoint(30, 60),
        ]);
    });
});

describe('territory stroke rasterization', () => {
    it('covers every column of a two-event horizontal drag without gaps', () => {
        const row = 100;
        const barrier = rasterizeTerritoryStroke([
            territoryCellCenterPoint(0, row),
            territoryCellCenterPoint(TERRITORY_GRID_WIDTH - 1, row),
        ]);

        expect(barrier.cells).toHaveLength(TERRITORY_GRID_WIDTH);
        for (let column = 0; column < TERRITORY_GRID_WIDTH; column++) {
            expect(isTerritoryBarrierCell(barrier, territoryCellIndex(column, row))).toBe(true);
        }
        expectFourConnected(barrier.cells);
    });

    it('adds orthogonal support cells at diagonal corner crossings', () => {
        const barrier = rasterizeTerritoryStroke([
            territoryCellCenterPoint(10, 10),
            territoryCellCenterPoint(14, 14),
        ]);

        for (const [column, row] of [[11, 10], [10, 11], [11, 11], [14, 14]]) {
            expect(isTerritoryBarrierCell(barrier, territoryCellIndex(column!, row!))).toBe(true);
        }
        expectFourConnected(barrier.cells);
    });

    it('produces the same barrier when the stroke direction is reversed', () => {
        const start = { u: 0.1234, v: 0.8765 };
        const end = { u: 0.7891, v: 0.2345 };
        const forward = rasterizeTerritoryStroke([start, end]);
        const backward = rasterizeTerritoryStroke([end, start]);

        expect(backward.cells).toEqual(forward.cells);
        expect(backward.bits).toEqual(forward.bits);
    });

    it('keeps exact map boundaries valid and returns sorted unique cells', () => {
        const barrier = rasterizeTerritoryStroke([
            { u: 0, v: 0 },
            { u: 1, v: 0 },
            { u: 1, v: 1 },
        ]);

        expect(barrier.cells[0]).toBe(0);
        expect(barrier.cells.at(-1)).toBe(
            territoryCellIndex(TERRITORY_GRID_WIDTH - 1, TERRITORY_GRID_HEIGHT - 1),
        );
        expect([...barrier.cells]).toEqual([...new Set(barrier.cells)].sort((a, b) => a - b));
        expectFourConnected(barrier.cells);
    });

    it('prepares a compact stored stroke and a continuous barrier in one operation', () => {
        const prepared = prepareTerritoryStroke([
            territoryCellCenterPoint(50, 50),
            territoryCellCenterPoint(300, 51),
            territoryCellCenterPoint(600, 50),
        ]);

        expect(prepared.sampledPoints.length).toBeGreaterThan(1_000);
        expect(prepared.simplifiedPoints.length).toBeLessThan(10);
        expect(prepared.barrier.cells.length).toBeGreaterThanOrEqual(551);
        expectFourConnected(prepared.barrier.cells);
    });

    it('rejects points outside the map and invalid algorithm options', () => {
        expect(() => sampleTerritoryStroke([{ u: -0.01, v: 0.5 }])).toThrow(RangeError);
        expect(() => sampleTerritoryStroke([{ u: 0.5, v: 0.5 }], 0)).toThrow(RangeError);
        expect(() => simplifyTerritoryStroke([{ u: 0.5, v: 0.5 }], -1)).toThrow(RangeError);
        expect(() => isTerritoryBarrierCell(rasterizeTerritoryStroke([]), -1))
            .toThrow(RangeError);
    });
});
