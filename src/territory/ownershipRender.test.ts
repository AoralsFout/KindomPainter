import { describe, expect, it } from 'vitest';
import { UNCLAIMED_COUNTRY_ID } from '@/domain/identity';
import {
    TERRITORY_GRID_CELL_COUNT,
    TERRITORY_GRID_HEIGHT,
    TERRITORY_GRID_WIDTH,
} from './gridConfig';
import { createTerritoryOwnershipRenderData } from './ownershipRender';

function bitsWith(cellIndices: readonly number[], cellCount: number): Uint8Array {
    const bits = new Uint8Array(Math.ceil(cellCount / 8));
    for (const cellIndex of cellIndices) {
        bits[cellIndex >>> 3] = bits[cellIndex >>> 3]! | (1 << (cellIndex & 7));
    }
    return bits;
}

function pixel(data: Uint8Array, cellIndex: number): number[] {
    return Array.from(data.slice(cellIndex * 4, cellIndex * 4 + 4));
}

describe('territory ownership render data', () => {
    it('splits three countries into land and water colors without coloring unclaimed cells', () => {
        const result = createTerritoryOwnershipRenderData({
            width: 4,
            height: 1,
            ownerIds: [UNCLAIMED_COUNTRY_ID, 'country:a', 'country:b', 'country:c'],
            ownerIndexByCell: Uint32Array.of(1, 2, 3, 0),
            landBits: bitsWith([0, 2, 3], 4),
            ownerColors: [null, '#0072B2', '#D55E00', '#009E73'],
            alpha: 120,
        });

        expect(result.land.visibleCellCount).toBe(2);
        expect(result.water.visibleCellCount).toBe(1);
        expect(pixel(result.land.data, 0)).toEqual([0, 114, 178, 120]);
        expect(pixel(result.water.data, 1)).toEqual([213, 94, 0, 120]);
        expect(pixel(result.land.data, 2)).toEqual([0, 158, 115, 120]);
        expect(pixel(result.land.data, 3)).toEqual([0, 0, 0, 0]);
    });

    it('emits each shared edge once while retaining outer and unclaimed borders', () => {
        const result = createTerritoryOwnershipRenderData({
            width: 3,
            height: 1,
            ownerIds: [UNCLAIMED_COUNTRY_ID, 'country:a', 'country:b', 'country:c'],
            ownerIndexByCell: Uint32Array.of(1, 2, 3),
            landBits: bitsWith([0, 1, 2], 3),
            ownerColors: [null, '#0072B2', '#D55E00', '#009E73'],
        });

        expect(result.boundarySegmentCount).toBe(10);
        const segments = Array.from({ length: result.boundarySegmentCount }, (_, index) => (
            Array.from(result.boundaryUvSegments.slice(index * 4, index * 4 + 4))
        ));
        const isVerticalSharedEdge = (segment: number[], expectedU: number): boolean => (
            Math.abs(segment[0]! - expectedU) < 1e-6
            && segment[1] === 0
            && Math.abs(segment[2]! - expectedU) < 1e-6
            && segment[3] === 1
        );
        const sharedAtOneThird = segments.filter((segment) => isVerticalSharedEdge(segment, 1 / 3));
        const sharedAtTwoThirds = segments.filter((segment) => isVerticalSharedEdge(segment, 2 / 3));
        expect(sharedAtOneThird).toHaveLength(1);
        expect(sharedAtTwoThirds).toHaveLength(1);
    });

    it('does not create borders between neighboring unclaimed cells', () => {
        const result = createTerritoryOwnershipRenderData({
            width: 3,
            height: 2,
            ownerIds: [UNCLAIMED_COUNTRY_ID, 'country:a'],
            ownerIndexByCell: Uint32Array.of(1, 0, 0, 0, 0, 0),
            landBits: bitsWith([0], 6),
            ownerColors: [null, '#0072B2'],
        });

        expect(result.boundarySegmentCount).toBe(4);
    });

    it('extracts three adjacent countries on the fixed grid within the interaction budget', () => {
        const owners = new Uint32Array(TERRITORY_GRID_CELL_COUNT);
        const firstBoundary = Math.floor(TERRITORY_GRID_WIDTH / 3);
        const secondBoundary = Math.floor(TERRITORY_GRID_WIDTH * 2 / 3);
        for (let row = 0; row < TERRITORY_GRID_HEIGHT; row++) {
            for (let column = 0; column < TERRITORY_GRID_WIDTH; column++) {
                owners[row * TERRITORY_GRID_WIDTH + column] = column < firstBoundary
                    ? 1
                    : column < secondBoundary ? 2 : 3;
            }
        }
        const landBits = new Uint8Array(Math.ceil(TERRITORY_GRID_CELL_COUNT / 8));
        landBits.fill(0xFF);
        const startedAt = performance.now();
        const result = createTerritoryOwnershipRenderData({
            width: TERRITORY_GRID_WIDTH,
            height: TERRITORY_GRID_HEIGHT,
            ownerIds: [UNCLAIMED_COUNTRY_ID, 'country:a', 'country:b', 'country:c'],
            ownerIndexByCell: owners,
            landBits,
            ownerColors: [null, '#0072B2', '#D55E00', '#009E73'],
        });

        expect(performance.now() - startedAt).toBeLessThan(2_000);
        expect(result.land.visibleCellCount).toBe(TERRITORY_GRID_CELL_COUNT);
        expect(result.water.visibleCellCount).toBe(0);
        expect(result.boundarySegmentCount).toBe(
            TERRITORY_GRID_HEIGHT * 4 + TERRITORY_GRID_WIDTH * 2,
        );
    });

    it('rejects inconsistent dimensions, owner indexes, colors, and alpha', () => {
        const valid = {
            width: 1,
            height: 1,
            ownerIds: [UNCLAIMED_COUNTRY_ID, 'country:a'],
            ownerIndexByCell: Uint32Array.of(1),
            landBits: bitsWith([0], 1),
            ownerColors: [null, '#0072B2'],
        } as const;

        expect(() => createTerritoryOwnershipRenderData({
            ...valid,
            ownerIndexByCell: new Uint32Array(0),
        })).toThrow('匹配格网尺寸');
        expect(() => createTerritoryOwnershipRenderData({
            ...valid,
            ownerIndexByCell: Uint32Array.of(2),
        })).toThrow('所有权索引不存在');
        expect(() => createTerritoryOwnershipRenderData({
            ...valid,
            ownerColors: [null],
        })).toThrow('一一对应');
        expect(() => createTerritoryOwnershipRenderData({
            ...valid,
            alpha: 256,
        })).toThrow('透明度');
    });
});
