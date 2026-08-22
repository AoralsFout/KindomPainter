import { describe, expect, it } from 'vitest';
import type { CompressedCellSet } from '@/domain/model';
import { TERRITORY_GRID_CELL_COUNT } from './gridConfig';
import { decodeTerritoryCellSet, encodeTerritoryCellSet } from './cellSet';

describe('territory compressed cell sets', () => {
    it('sorts, deduplicates and merges adjacent cells into canonical runs', () => {
        expect(encodeTerritoryCellSet([9, 8, 7, 7, 1, 3, 2, 100])).toEqual({
            encoding: 'rle-v1',
            runs: [
                { start: 1, length: 3 },
                { start: 7, length: 3 },
                { start: 100, length: 1 },
            ],
        });
    });

    it('round-trips empty, sparse, dense and grid-boundary sets', () => {
        const fixtures = [
            [],
            [0, TERRITORY_GRID_CELL_COUNT - 1],
            [3, 4, 5, 6, 400, 402],
            Array.from({ length: 1024 }, (_, index) => 2048 + index),
        ];
        for (const fixture of fixtures) {
            expect(Array.from(decodeTerritoryCellSet(encodeTerritoryCellSet(fixture)))).toEqual(fixture);
        }
    });

    it('rejects invalid source indices before encoding', () => {
        expect(() => encodeTerritoryCellSet([-1])).toThrow(RangeError);
        expect(() => encodeTerritoryCellSet([TERRITORY_GRID_CELL_COUNT])).toThrow(RangeError);
        expect(() => encodeTerritoryCellSet([1.5])).toThrow(RangeError);
    });

    it.each([
        [{ encoding: 'rle-v1', runs: [{ start: 1, length: 2 }, { start: 3, length: 1 }] }, '相邻'],
        [{ encoding: 'rle-v1', runs: [{ start: 3, length: 2 }, { start: 2, length: 1 }] }, '重叠'],
        [{ encoding: 'rle-v1', runs: [{ start: TERRITORY_GRID_CELL_COUNT - 1, length: 2 }] }, '越过'],
        [{ encoding: 'rle-v1', runs: [{ start: 0, length: 0 }] }, '长度'],
    ])('rejects non-canonical or invalid runs %#', (cellSet, message) => {
        expect(() => decodeTerritoryCellSet(cellSet as CompressedCellSet)).toThrow(message);
    });

    it('rejects unknown runtime encodings', () => {
        expect(() => decodeTerritoryCellSet({
            encoding: 'other',
            runs: [],
        } as unknown as CompressedCellSet)).toThrow(TypeError);
    });
});
