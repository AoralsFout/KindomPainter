import type { CompressedCellSet, TerritoryCellRun } from '@/domain/model';
import { TERRITORY_GRID_CELL_COUNT } from './gridConfig';

function assertCellIndex(cellIndex: number): void {
    if (!Number.isSafeInteger(cellIndex) || cellIndex < 0 || cellIndex >= TERRITORY_GRID_CELL_COUNT) {
        throw new RangeError(`领土格网索引越界：${cellIndex}`);
    }
}

function runEndExclusive(run: TerritoryCellRun): number {
    if (!Number.isSafeInteger(run.start) || run.start < 0) {
        throw new RangeError(`游程起点无效：${run.start}`);
    }
    if (!Number.isSafeInteger(run.length) || run.length <= 0) {
        throw new RangeError(`游程长度无效：${run.length}`);
    }
    const end = run.start + run.length;
    if (!Number.isSafeInteger(end) || end > TERRITORY_GRID_CELL_COUNT) {
        throw new RangeError(`游程越过领土格网：${run.start}+${run.length}`);
    }
    return end;
}

/** 无序输入会先排序并去重；相邻单元总是合并为唯一的规范游程。 */
export function encodeTerritoryCellSet(cellIndices: Iterable<number>): CompressedCellSet {
    const sorted = Array.from(cellIndices);
    sorted.forEach(assertCellIndex);
    sorted.sort((left, right) => left - right);
    const runs: TerritoryCellRun[] = [];

    let runStart: number | null = null;
    let previous = -1;
    for (const cellIndex of sorted) {
        if (cellIndex === previous) continue;
        if (runStart === null) {
            runStart = cellIndex;
        } else if (cellIndex !== previous + 1) {
            runs.push({ start: runStart, length: previous - runStart + 1 });
            runStart = cellIndex;
        }
        previous = cellIndex;
    }
    if (runStart !== null) {
        runs.push({ start: runStart, length: previous - runStart + 1 });
    }

    return { encoding: 'rle-v1', runs };
}

/** 解码时要求游程已排序、不重叠且不相邻，确保项目文件只有一种规范表示。 */
export function decodeTerritoryCellSet(cellSet: CompressedCellSet): Uint32Array {
    if ((cellSet as { encoding?: unknown }).encoding !== 'rle-v1' || !Array.isArray(cellSet.runs)) {
        throw new TypeError('压缩单元集必须使用 rle-v1');
    }

    let decodedLength = 0;
    let previousEnd = -1;
    for (const run of cellSet.runs) {
        const end = runEndExclusive(run);
        if (previousEnd >= 0 && run.start <= previousEnd) {
            throw new RangeError(
                run.start === previousEnd ? '相邻游程必须合并' : '游程必须升序且不能重叠',
            );
        }
        decodedLength += run.length;
        previousEnd = end;
    }

    const cells = new Uint32Array(decodedLength);
    let offset = 0;
    for (const run of cellSet.runs) {
        const end = run.start + run.length;
        for (let cellIndex = run.start; cellIndex < end; cellIndex++) {
            cells[offset++] = cellIndex;
        }
    }
    return cells;
}
