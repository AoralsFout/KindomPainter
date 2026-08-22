import type { GridCellMask } from './enclosure';

export type SourcePathEnclosureResult =
    | { readonly status: 'valid'; readonly cells: Uint32Array; readonly bits: Uint8Array }
    | { readonly status: 'invalid'; readonly reason: 'no-enclosed-territory' };

function hasCell(mask: GridCellMask, cellIndex: number): boolean {
    return (mask.bits[cellIndex >>> 3]! & (1 << (cellIndex & 7))) !== 0;
}

function addBit(bits: Uint8Array, cellIndex: number): void {
    bits[cellIndex >>> 3] = bits[cellIndex >>> 3]! | (1 << (cellIndex & 7));
}

function visitNeighbors(mask: GridCellMask, cellIndex: number, visit: (cell: number) => void): void {
    const column = cellIndex % mask.width;
    if (column > 0) visit(cellIndex - 1);
    if (column + 1 < mask.width) visit(cellIndex + 1);
    if (cellIndex >= mask.width) visit(cellIndex - mask.width);
    if (cellIndex + mask.width < mask.cellCount) visit(cellIndex + mask.width);
}

/**
 * 以源连通区域中的确定性最短路径补齐画线首尾，再取得闭环内部的非源单元。
 * 主要用于无主地触及世界边缘、传统“边缘泛洪差集”没有外部种子的情况。
 */
export function findSourcePathEnclosure(input: {
    readonly sourceComponent: GridCellMask;
    readonly barrier: GridCellMask;
    readonly startCellIndex: number;
    readonly endCellIndex: number;
}): SourcePathEnclosureResult {
    const { sourceComponent, barrier, startCellIndex, endCellIndex } = input;
    const previous = new Int32Array(sourceComponent.cellCount);
    previous.fill(-1);
    const queue = new Uint32Array(sourceComponent.cellCount);
    let head = 0;
    let tail = 1;
    queue[0] = startCellIndex;
    previous[startCellIndex] = startCellIndex;
    while (head < tail && previous[endCellIndex]! < 0) {
        const cellIndex = queue[head++]!;
        visitNeighbors(sourceComponent, cellIndex, (neighbor) => {
            if (previous[neighbor]! >= 0 || !hasCell(sourceComponent, neighbor)) return;
            previous[neighbor] = cellIndex;
            queue[tail++] = neighbor;
        });
    }
    if (previous[endCellIndex]! < 0) return Object.freeze({ status: 'invalid', reason: 'no-enclosed-territory' });

    const closedBarrierBits = barrier.bits.slice();
    let pathCell = endCellIndex;
    while (pathCell !== startCellIndex) {
        addBit(closedBarrierBits, pathCell);
        pathCell = previous[pathCell]!;
    }
    addBit(closedBarrierBits, startCellIndex);

    const exterior = new Uint8Array(sourceComponent.cellCount);
    head = 0;
    tail = 0;
    const enqueue = (cellIndex: number): void => {
        if (exterior[cellIndex] !== 0
            || (closedBarrierBits[cellIndex >>> 3]! & (1 << (cellIndex & 7))) !== 0) return;
        exterior[cellIndex] = 1;
        queue[tail++] = cellIndex;
    };
    const topOffset = (sourceComponent.height - 1) * sourceComponent.width;
    for (let column = 0; column < sourceComponent.width; column++) {
        enqueue(column);
        enqueue(topOffset + column);
    }
    for (let row = 1; row + 1 < sourceComponent.height; row++) {
        const offset = row * sourceComponent.width;
        enqueue(offset);
        enqueue(offset + sourceComponent.width - 1);
    }
    while (head < tail) visitNeighbors(sourceComponent, queue[head++]!, enqueue);

    const bits = new Uint8Array(sourceComponent.bits.length);
    const cells: number[] = [];
    for (let cellIndex = 0; cellIndex < sourceComponent.cellCount; cellIndex++) {
        if (hasCell(sourceComponent, cellIndex)) continue;
        const onUserBarrier = hasCell(barrier, cellIndex);
        if (exterior[cellIndex] !== 0 && !onUserBarrier) continue;
        addBit(bits, cellIndex);
        cells.push(cellIndex);
    }
    if (cells.length === 0) return Object.freeze({ status: 'invalid', reason: 'no-enclosed-territory' });
    return Object.freeze({ status: 'valid', cells: Uint32Array.from(cells), bits });
}
