import type { NormalizedPoint } from '@/domain/model';
import {
    TERRITORY_GRID_CELL_COUNT,
    TERRITORY_GRID_HEIGHT,
    TERRITORY_GRID_WIDTH,
} from './gridConfig';
import { normalizedPointToTerritoryCell } from './gridCoordinates';

export const DEFAULT_STROKE_SAMPLE_SPACING_CELLS = 0.5;
export const DEFAULT_STROKE_SIMPLIFY_TOLERANCE_CELLS = 0.35;

const BITS_PER_BYTE = 8;
const MAX_STROKE_SAMPLE_COUNT = 1_000_000;
const TRAVERSAL_TIE_EPSILON = 1e-12;

export interface TerritoryStrokeBarrier {
    readonly width: typeof TERRITORY_GRID_WIDTH;
    readonly height: typeof TERRITORY_GRID_HEIGHT;
    readonly cellCount: typeof TERRITORY_GRID_CELL_COUNT;
    /** 按固定格网索引升序排列的屏障单元。 */
    readonly cells: Uint32Array;
    /** 每个格网单元占一位；位序与陆地掩码一致。 */
    readonly bits: Uint8Array;
}

export interface TerritoryStrokePreparation {
    readonly sampledPoints: readonly NormalizedPoint[];
    readonly simplifiedPoints: readonly NormalizedPoint[];
    readonly barrier: TerritoryStrokeBarrier;
}

export interface TerritoryStrokeOptions {
    readonly maximumSampleSpacingCells?: number;
    readonly simplifyToleranceCells?: number;
}

function assertNormalizedPoint(point: NormalizedPoint, index: number): void {
    if (!Number.isFinite(point.u) || !Number.isFinite(point.v)
        || point.u < 0 || point.u > 1 || point.v < 0 || point.v > 1) {
        throw new RangeError(`画线点 ${index} 必须位于归一化地图内`);
    }
}

function assertPositiveFinite(value: number, name: string): void {
    if (!Number.isFinite(value) || value <= 0) {
        throw new RangeError(`${name} 必须是正有限数`);
    }
}

function assertNonNegativeFinite(value: number, name: string): void {
    if (!Number.isFinite(value) || value < 0) {
        throw new RangeError(`${name} 必须是非负有限数`);
    }
}

function cloneValidatedPoints(points: readonly NormalizedPoint[]): NormalizedPoint[] {
    return points.map((point, index) => {
        assertNormalizedPoint(point, index);
        return { u: point.u, v: point.v };
    });
}

function gridDistance(first: NormalizedPoint, second: NormalizedPoint): number {
    return Math.hypot(
        (second.u - first.u) * TERRITORY_GRID_WIDTH,
        (second.v - first.v) * TERRITORY_GRID_HEIGHT,
    );
}

/**
 * 在线性指针事件之间补点，使相邻样本在领土格网度量下不超过指定距离。
 * 原始顶点和首尾点均原样保留。
 */
export function sampleTerritoryStroke(
    points: readonly NormalizedPoint[],
    maximumSpacingCells = DEFAULT_STROKE_SAMPLE_SPACING_CELLS,
): NormalizedPoint[] {
    assertPositiveFinite(maximumSpacingCells, '最大采样间距');
    const source = cloneValidatedPoints(points);
    if (source.length <= 1) return source;

    const sampled: NormalizedPoint[] = [source[0]!];
    for (let index = 1; index < source.length; index++) {
        const start = source[index - 1]!;
        const end = source[index]!;
        const steps = Math.max(1, Math.ceil(gridDistance(start, end) / maximumSpacingCells));
        if (sampled.length + steps > MAX_STROKE_SAMPLE_COUNT) {
            throw new RangeError(`画线采样点超过上限：${MAX_STROKE_SAMPLE_COUNT}`);
        }
        for (let step = 1; step <= steps; step++) {
            const ratio = step / steps;
            sampled.push({
                u: start.u + (end.u - start.u) * ratio,
                v: start.v + (end.v - start.v) * ratio,
            });
        }
    }
    return sampled;
}

function squaredGridDistanceToSegment(
    point: NormalizedPoint,
    start: NormalizedPoint,
    end: NormalizedPoint,
): number {
    const pointX = point.u * TERRITORY_GRID_WIDTH;
    const pointY = point.v * TERRITORY_GRID_HEIGHT;
    const startX = start.u * TERRITORY_GRID_WIDTH;
    const startY = start.v * TERRITORY_GRID_HEIGHT;
    const deltaX = (end.u - start.u) * TERRITORY_GRID_WIDTH;
    const deltaY = (end.v - start.v) * TERRITORY_GRID_HEIGHT;
    const squaredLength = deltaX * deltaX + deltaY * deltaY;
    if (squaredLength === 0) {
        return (pointX - startX) ** 2 + (pointY - startY) ** 2;
    }
    const projection = Math.min(1, Math.max(0,
        ((pointX - startX) * deltaX + (pointY - startY) * deltaY) / squaredLength,
    ));
    const nearestX = startX + projection * deltaX;
    const nearestY = startY + projection * deltaY;
    return (pointX - nearestX) ** 2 + (pointY - nearestY) ** 2;
}

function removeConsecutiveDuplicates(points: readonly NormalizedPoint[]): NormalizedPoint[] {
    const unique: NormalizedPoint[] = [];
    for (const point of points) {
        const previous = unique.at(-1);
        if (previous?.u === point.u && previous.v === point.v) continue;
        unique.push(point);
    }
    return unique;
}

/** 使用 Ramer-Douglas-Peucker 算法按领土格网单元误差简化折线。 */
export function simplifyTerritoryStroke(
    points: readonly NormalizedPoint[],
    toleranceCells = DEFAULT_STROKE_SIMPLIFY_TOLERANCE_CELLS,
): NormalizedPoint[] {
    assertNonNegativeFinite(toleranceCells, '简化容差');
    const source = removeConsecutiveDuplicates(cloneValidatedPoints(points));
    if (source.length <= 2) return source;

    const retained = new Uint8Array(source.length);
    retained[0] = 1;
    retained[source.length - 1] = 1;
    const segments: Array<readonly [number, number]> = [[0, source.length - 1]];
    const squaredTolerance = toleranceCells * toleranceCells;

    while (segments.length > 0) {
        const [startIndex, endIndex] = segments.pop()!;
        let farthestIndex = -1;
        let farthestSquaredDistance = squaredTolerance;
        for (let index = startIndex + 1; index < endIndex; index++) {
            const squaredDistance = squaredGridDistanceToSegment(
                source[index]!,
                source[startIndex]!,
                source[endIndex]!,
            );
            if (squaredDistance > farthestSquaredDistance) {
                farthestSquaredDistance = squaredDistance;
                farthestIndex = index;
            }
        }
        if (farthestIndex < 0) continue;
        retained[farthestIndex] = 1;
        segments.push([startIndex, farthestIndex], [farthestIndex, endIndex]);
    }

    return source.filter((_, index) => retained[index] === 1);
}

function traversalValues(
    coordinate: number,
    cell: number,
    delta: number,
): { step: number; maximum: number; increment: number } {
    if (delta === 0) {
        return { step: 0, maximum: Number.POSITIVE_INFINITY, increment: Number.POSITIVE_INFINITY };
    }
    const step = delta > 0 ? 1 : -1;
    const boundary = delta > 0 ? cell + 1 : cell;
    return {
        step,
        maximum: (boundary - coordinate) / delta,
        increment: 1 / Math.abs(delta),
    };
}

function traversalValuesTie(first: number, second: number): boolean {
    if (!Number.isFinite(first) || !Number.isFinite(second)) return first === second;
    return Math.abs(first - second)
        <= TRAVERSAL_TIE_EPSILON * Math.max(1, Math.abs(first), Math.abs(second));
}

/**
 * 将折线栅格化为四连通的超覆盖屏障。
 *
 * 线段穿过格角时会同时加入两个正交邻格，避免后续四邻域泛洪从对角缝隙泄漏。
 */
export function rasterizeTerritoryStroke(
    points: readonly NormalizedPoint[],
): TerritoryStrokeBarrier {
    const source = cloneValidatedPoints(points);
    const bits = new Uint8Array(Math.ceil(TERRITORY_GRID_CELL_COUNT / BITS_PER_BYTE));
    const cells: number[] = [];

    const addCell = (column: number, row: number): void => {
        if (column < 0 || column >= TERRITORY_GRID_WIDTH
            || row < 0 || row >= TERRITORY_GRID_HEIGHT) return;
        const cellIndex = row * TERRITORY_GRID_WIDTH + column;
        const byteIndex = cellIndex >>> 3;
        const bit = 1 << (cellIndex & 7);
        if ((bits[byteIndex]! & bit) !== 0) return;
        bits[byteIndex] = bits[byteIndex]! | bit;
        cells.push(cellIndex);
    };

    const rasterizeSegment = (start: NormalizedPoint, end: NormalizedPoint): void => {
        const startCell = normalizedPointToTerritoryCell(start)!;
        const endCell = normalizedPointToTerritoryCell(end)!;
        let column = startCell.column;
        let row = startCell.row;
        addCell(column, row);
        if (column === endCell.column && row === endCell.row) return;

        const startX = start.u * TERRITORY_GRID_WIDTH;
        const startY = start.v * TERRITORY_GRID_HEIGHT;
        const deltaX = (end.u - start.u) * TERRITORY_GRID_WIDTH;
        const deltaY = (end.v - start.v) * TERRITORY_GRID_HEIGHT;
        const xTraversal = traversalValues(startX, column, deltaX);
        const yTraversal = traversalValues(startY, row, deltaY);
        let maximumX = xTraversal.maximum;
        let maximumY = yTraversal.maximum;

        while (column !== endCell.column || row !== endCell.row) {
            const needsColumnStep = column !== endCell.column;
            const needsRowStep = row !== endCell.row;
            if (needsColumnStep && needsRowStep && traversalValuesTie(maximumX, maximumY)) {
                const nextColumn = column + xTraversal.step;
                const nextRow = row + yTraversal.step;
                addCell(nextColumn, row);
                addCell(column, nextRow);
                column = nextColumn;
                row = nextRow;
                maximumX += xTraversal.increment;
                maximumY += yTraversal.increment;
            } else if (needsColumnStep && (!needsRowStep || maximumX < maximumY)) {
                column += xTraversal.step;
                maximumX += xTraversal.increment;
            } else {
                row += yTraversal.step;
                maximumY += yTraversal.increment;
            }
            addCell(column, row);
        }
    };

    if (source.length === 1) addCell(
        normalizedPointToTerritoryCell(source[0]!)!.column,
        normalizedPointToTerritoryCell(source[0]!)!.row,
    );
    for (let index = 1; index < source.length; index++) {
        rasterizeSegment(source[index - 1]!, source[index]!);
    }

    cells.sort((left, right) => left - right);
    return Object.freeze({
        width: TERRITORY_GRID_WIDTH,
        height: TERRITORY_GRID_HEIGHT,
        cellCount: TERRITORY_GRID_CELL_COUNT,
        cells: Uint32Array.from(cells),
        bits,
    });
}

export function isTerritoryBarrierCell(
    barrier: TerritoryStrokeBarrier,
    cellIndex: number,
): boolean {
    if (!Number.isSafeInteger(cellIndex) || cellIndex < 0 || cellIndex >= barrier.cellCount) {
        throw new RangeError(`领土格网索引越界：${cellIndex}`);
    }
    return (barrier.bits[cellIndex >>> 3]! & (1 << (cellIndex & 7))) !== 0;
}

export function prepareTerritoryStroke(
    points: readonly NormalizedPoint[],
    options: TerritoryStrokeOptions = {},
): TerritoryStrokePreparation {
    const sampledPoints = sampleTerritoryStroke(
        points,
        options.maximumSampleSpacingCells,
    );
    const simplifiedPoints = simplifyTerritoryStroke(
        sampledPoints,
        options.simplifyToleranceCells,
    );
    return Object.freeze({
        sampledPoints: Object.freeze(sampledPoints),
        simplifiedPoints: Object.freeze(simplifiedPoints),
        barrier: rasterizeTerritoryStroke(simplifiedPoints),
    });
}
