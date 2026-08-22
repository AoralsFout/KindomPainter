import { describe, expect, it } from 'vitest';
import { createDefaultTerrainConfig } from '@/domain/terrain';
import {
    TERRITORY_GRID_CELL_COUNT,
    TERRITORY_GRID_HEIGHT,
    TERRITORY_GRID_WIDTH,
} from './gridConfig';
import {
    connectedComponentAt,
    labelConnectedComponents4,
    labelLandComponents,
    type BinaryCellSource,
} from './connectedComponents';
import { createTerritoryLandMask } from './landMask';

function sourceFromRows(rowsFromTop: readonly string[]): BinaryCellSource {
    const height = rowsFromTop.length;
    const width = rowsFromTop[0]!.length;
    if (rowsFromTop.some((row) => row.length !== width)) {
        throw new Error('测试格网的每行宽度必须一致');
    }
    const rowsFromBottom = [...rowsFromTop].reverse();
    return {
        width,
        height,
        cellCount: width * height,
        isIncluded(cellIndex) {
            const column = cellIndex % width;
            const row = Math.floor(cellIndex / width);
            return rowsFromBottom[row]![column] === '#';
        },
    };
}

describe('four-neighbor connected components', () => {
    it('keeps diagonal cells separate and numbers them by bottom-left row-major discovery', () => {
        const result = labelConnectedComponents4(sourceFromRows([
            '.#',
            '#.',
        ]));

        expect([...result.labels]).toEqual([1, 0, 0, 2]);
        expect(result.components).toEqual([
            {
                label: 1,
                firstCellIndex: 0,
                cellCount: 1,
                bounds: { minColumn: 0, maxColumn: 0, minRow: 0, maxRow: 0 },
            },
            {
                label: 2,
                firstCellIndex: 3,
                cellCount: 1,
                bounds: { minColumn: 1, maxColumn: 1, minRow: 1, maxRow: 1 },
            },
        ]);
    });

    it('finds a mainland and enclosed fly territory with exact sizes and bounds', () => {
        const result = labelConnectedComponents4(sourceFromRows([
            '#######',
            '#.....#',
            '#..#..#',
            '#.....#',
            '#######',
        ]));

        expect(result.components).toHaveLength(2);
        expect(result.components[0]).toMatchObject({
            label: 1,
            firstCellIndex: 0,
            cellCount: 20,
            bounds: { minColumn: 0, maxColumn: 6, minRow: 0, maxRow: 4 },
        });
        expect(result.components[1]).toMatchObject({
            label: 2,
            firstCellIndex: 17,
            cellCount: 1,
            bounds: { minColumn: 3, maxColumn: 3, minRow: 2, maxRow: 2 },
        });
    });

    it('connects through a one-cell-wide orthogonal channel without leaking diagonally', () => {
        const connected = labelConnectedComponents4(sourceFromRows([
            '##...',
            '.#...',
            '.###.',
            '...#.',
            '...##',
        ]));
        const diagonalOnly = labelConnectedComponents4(sourceFromRows([
            '...##',
            '...#.',
            '..#..',
            '.#...',
            '##...',
        ]));

        expect(connected.components).toHaveLength(1);
        expect(connected.components[0]!.cellCount).toBe(9);
        expect(diagonalOnly.components).toHaveLength(3);
        expect(diagonalOnly.components.map((component) => component.cellCount)).toEqual([3, 1, 3]);
    });

    it('queries included cells and rejects invalid indices or dimensions', () => {
        const result = labelConnectedComponents4(sourceFromRows(['#.', '..']));

        expect(connectedComponentAt(result, 2)).toBe(result.components[0]);
        expect(connectedComponentAt(result, 0)).toBeNull();
        expect(() => connectedComponentAt(result, result.cellCount)).toThrow(RangeError);
        expect(() => labelConnectedComponents4({
            width: 2,
            height: 2,
            cellCount: 3,
            isIncluded: () => false,
        })).toThrow(RangeError);
    });

    it('labels a complete fixed-size territory grid within the synchronous gate', () => {
        const startedAt = performance.now();
        const result = labelConnectedComponents4({
            width: TERRITORY_GRID_WIDTH,
            height: TERRITORY_GRID_HEIGHT,
            cellCount: TERRITORY_GRID_CELL_COUNT,
            isIncluded: () => true,
        });
        const elapsedMs = performance.now() - startedAt;

        expect(result.components).toHaveLength(1);
        expect(result.components[0]).toMatchObject({
            label: 1,
            firstCellIndex: 0,
            cellCount: TERRITORY_GRID_CELL_COUNT,
            bounds: {
                minColumn: 0,
                maxColumn: TERRITORY_GRID_WIDTH - 1,
                minRow: 0,
                maxRow: TERRITORY_GRID_HEIGHT - 1,
            },
        });
        expect(result.labels[0]).toBe(1);
        expect(result.labels[TERRITORY_GRID_CELL_COUNT - 1]).toBe(1);
        expect(elapsedMs).toBeLessThan(2_000);
    });

    it('partitions every land cell in a deterministic real terrain mask', () => {
        const mask = createTerritoryLandMask(createDefaultTerrainConfig('component-gate'));
        const result = labelLandComponents(mask);
        const labeledLandCount = result.components.reduce(
            (total, component) => total + component.cellCount,
            0,
        );

        expect(result.components.length).toBeGreaterThan(0);
        expect(labeledLandCount).toBe(mask.landCellCount);
        expect(result.labels[0]).toBe(0);
        expect(result.labels[TERRITORY_GRID_CELL_COUNT - 1]).toBe(0);
        expect(labelLandComponents(mask).labels).toEqual(result.labels);
    });
});
