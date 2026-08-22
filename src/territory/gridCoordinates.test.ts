import { describe, expect, it } from 'vitest';
import {
    TERRITORY_GRID_CELL_COUNT,
    TERRITORY_GRID_HEIGHT,
    TERRITORY_GRID_WIDTH,
} from './gridConfig';
import {
    normalizedPointToTerritoryCell,
    normalizedPointToTerritoryCellIndex,
    territoryCellCenterPoint,
    territoryCellFromIndex,
    territoryCellIndex,
} from './gridCoordinates';

describe('territory grid coordinates', () => {
    it('uses bottom-left row-major linear indices', () => {
        expect(territoryCellIndex(0, 0)).toBe(0);
        expect(territoryCellIndex(TERRITORY_GRID_WIDTH - 1, 0)).toBe(TERRITORY_GRID_WIDTH - 1);
        expect(territoryCellIndex(0, 1)).toBe(TERRITORY_GRID_WIDTH);
        expect(territoryCellIndex(
            TERRITORY_GRID_WIDTH - 1,
            TERRITORY_GRID_HEIGHT - 1,
        )).toBe(TERRITORY_GRID_CELL_COUNT - 1);
    });

    it('maps all normalized corners into the fixed grid, including exact 1 boundaries', () => {
        expect(normalizedPointToTerritoryCell({ u: 0, v: 0 })).toEqual({ column: 0, row: 0 });
        expect(normalizedPointToTerritoryCell({ u: 1, v: 1 })).toEqual({
            column: TERRITORY_GRID_WIDTH - 1,
            row: TERRITORY_GRID_HEIGHT - 1,
        });
        expect(normalizedPointToTerritoryCell({ u: 1, v: 0 })).toEqual({
            column: TERRITORY_GRID_WIDTH - 1,
            row: 0,
        });
        expect(normalizedPointToTerritoryCell({ u: 0, v: 1 })).toEqual({
            column: 0,
            row: TERRITORY_GRID_HEIGHT - 1,
        });
    });

    it('rejects non-finite and out-of-map normalized points', () => {
        expect(normalizedPointToTerritoryCell({ u: -Number.EPSILON, v: 0.5 })).toBeNull();
        expect(normalizedPointToTerritoryCell({ u: 0.5, v: 1 + Number.EPSILON })).toBeNull();
        expect(normalizedPointToTerritoryCell({ u: Number.NaN, v: 0.5 })).toBeNull();
        expect(normalizedPointToTerritoryCell({ u: 0.5, v: Number.POSITIVE_INFINITY })).toBeNull();
    });

    it('round-trips cell centers through normalized coordinates', () => {
        const cells = [
            { column: 0, row: 0 },
            { column: TERRITORY_GRID_WIDTH - 1, row: TERRITORY_GRID_HEIGHT - 1 },
            { column: 517, row: 333 },
        ];
        for (const cell of cells) {
            const center = territoryCellCenterPoint(cell.column, cell.row);
            expect(normalizedPointToTerritoryCell(center)).toEqual(cell);
            expect(normalizedPointToTerritoryCellIndex(center)).toBe(
                territoryCellIndex(cell.column, cell.row),
            );
        }
    });

    it('round-trips valid indices and rejects invalid coordinates or indices', () => {
        for (const index of [0, 1, TERRITORY_GRID_WIDTH, TERRITORY_GRID_CELL_COUNT - 1]) {
            const cell = territoryCellFromIndex(index);
            expect(territoryCellIndex(cell.column, cell.row)).toBe(index);
        }
        expect(() => territoryCellIndex(-1, 0)).toThrow(RangeError);
        expect(() => territoryCellIndex(0, TERRITORY_GRID_HEIGHT)).toThrow(RangeError);
        expect(() => territoryCellFromIndex(TERRITORY_GRID_CELL_COUNT)).toThrow(RangeError);
        expect(() => territoryCellFromIndex(0.5)).toThrow(RangeError);
    });
});
