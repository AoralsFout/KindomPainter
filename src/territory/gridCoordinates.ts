import type { NormalizedPoint } from '@/domain/model';
import {
    TERRITORY_GRID_CELL_COUNT,
    TERRITORY_GRID_HEIGHT,
    TERRITORY_GRID_WIDTH,
} from './gridConfig';

export interface TerritoryCellCoordinate {
    column: number;
    row: number;
}

function isValidGridCoordinate(value: number, limit: number): boolean {
    return Number.isSafeInteger(value) && value >= 0 && value < limit;
}

export function territoryCellIndex(column: number, row: number): number {
    if (!isValidGridCoordinate(column, TERRITORY_GRID_WIDTH)
        || !isValidGridCoordinate(row, TERRITORY_GRID_HEIGHT)) {
        throw new RangeError(`领土格网坐标越界：(${column}, ${row})`);
    }
    return row * TERRITORY_GRID_WIDTH + column;
}

export function territoryCellFromIndex(cellIndex: number): TerritoryCellCoordinate {
    if (!Number.isSafeInteger(cellIndex) || cellIndex < 0 || cellIndex >= TERRITORY_GRID_CELL_COUNT) {
        throw new RangeError(`领土格网索引越界：${cellIndex}`);
    }
    return {
        column: cellIndex % TERRITORY_GRID_WIDTH,
        row: Math.floor(cellIndex / TERRITORY_GRID_WIDTH),
    };
}

/** 将闭区间 [0,1] 的逻辑坐标映射到包含它的格网单元；地图外返回 null。 */
export function normalizedPointToTerritoryCell(
    point: NormalizedPoint,
): TerritoryCellCoordinate | null {
    if (!Number.isFinite(point.u) || !Number.isFinite(point.v)
        || point.u < 0 || point.u > 1 || point.v < 0 || point.v > 1) {
        return null;
    }
    return {
        column: Math.min(TERRITORY_GRID_WIDTH - 1, Math.floor(point.u * TERRITORY_GRID_WIDTH)),
        row: Math.min(TERRITORY_GRID_HEIGHT - 1, Math.floor(point.v * TERRITORY_GRID_HEIGHT)),
    };
}

export function normalizedPointToTerritoryCellIndex(point: NormalizedPoint): number | null {
    const cell = normalizedPointToTerritoryCell(point);
    return cell ? territoryCellIndex(cell.column, cell.row) : null;
}

export function territoryCellCenterPoint(
    column: number,
    row: number,
): NormalizedPoint {
    territoryCellIndex(column, row);
    return {
        u: (column + 0.5) / TERRITORY_GRID_WIDTH,
        v: (row + 0.5) / TERRITORY_GRID_HEIGHT,
    };
}
