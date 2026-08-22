export interface GridCellMask {
    readonly width: number;
    readonly height: number;
    readonly cellCount: number;
    /** 行优先、左下原点、每字节低位在前。 */
    readonly bits: Uint8Array;
}

export interface TerritoryEnclosureInput {
    readonly landMask: GridCellMask;
    /** 必须且只能包含起终点所属的一个四邻域连通区域。 */
    readonly sourceComponent: GridCellMask;
    /** 必须是包含起终点的单一四邻域连续屏障。 */
    readonly barrier: GridCellMask;
    readonly startCellIndex: number;
    readonly endCellIndex: number;
}

export type TerritoryEnclosureInvalidReason =
    | 'start-outside-source-component'
    | 'end-outside-source-component'
    | 'barrier-misses-start'
    | 'barrier-misses-end'
    | 'source-component-contains-water'
    | 'source-component-not-connected'
    | 'barrier-not-connected'
    | 'stroke-does-not-leave-source-component'
    | 'no-enclosed-land';

export type TerritoryEnclosureResult =
    | {
        readonly status: 'valid';
        readonly cells: Uint32Array;
        readonly bits: Uint8Array;
        /** 不含画线屏障自身的新增陆地单元数。 */
        readonly interiorLandCellCount: number;
        /** 位于画线屏障上的新增陆地单元数。 */
        readonly boundaryLandCellCount: number;
    }
    | {
        readonly status: 'invalid';
        readonly reason: TerritoryEnclosureInvalidReason;
    };

const BITS_PER_BYTE = 8;

function invalid(reason: TerritoryEnclosureInvalidReason): TerritoryEnclosureResult {
    return Object.freeze({ status: 'invalid', reason });
}

function validateMask(mask: GridCellMask, name: string): void {
    if (!Number.isSafeInteger(mask.width) || mask.width <= 0
        || !Number.isSafeInteger(mask.height) || mask.height <= 0
        || !Number.isSafeInteger(mask.cellCount) || mask.cellCount <= 0
        || mask.width * mask.height !== mask.cellCount) {
        throw new RangeError(`${name}尺寸无效`);
    }
    const expectedByteCount = Math.ceil(mask.cellCount / BITS_PER_BYTE);
    if (mask.bits.length !== expectedByteCount) {
        throw new RangeError(`${name}字节数无效：${mask.bits.length}`);
    }
}

function validateCompatibleMasks(input: TerritoryEnclosureInput): void {
    validateMask(input.landMask, '陆地掩码');
    validateMask(input.sourceComponent, '源连通区域');
    validateMask(input.barrier, '画线屏障');
    for (const mask of [input.sourceComponent, input.barrier]) {
        if (mask.width !== input.landMask.width
            || mask.height !== input.landMask.height
            || mask.cellCount !== input.landMask.cellCount) {
            throw new RangeError('补边闭合输入格网尺寸必须一致');
        }
    }
    for (const cellIndex of [input.startCellIndex, input.endCellIndex]) {
        if (!Number.isSafeInteger(cellIndex)
            || cellIndex < 0
            || cellIndex >= input.landMask.cellCount) {
            throw new RangeError(`补边闭合格网索引越界：${cellIndex}`);
        }
    }
}

function hasCell(mask: GridCellMask, cellIndex: number): boolean {
    return (mask.bits[cellIndex >>> 3]! & (1 << (cellIndex & 7))) !== 0;
}

function addBit(bits: Uint8Array, cellIndex: number): void {
    const byteIndex = cellIndex >>> 3;
    bits[byteIndex] = bits[byteIndex]! | (1 << (cellIndex & 7));
}

function visitNeighbors(
    cellIndex: number,
    width: number,
    cellCount: number,
    visit: (neighborIndex: number) => void,
): void {
    const column = cellIndex % width;
    if (column > 0) visit(cellIndex - 1);
    if (column + 1 < width) visit(cellIndex + 1);
    if (cellIndex >= width) visit(cellIndex - width);
    if (cellIndex + width < cellCount) visit(cellIndex + width);
}

function isSingleConnectedMask(mask: GridCellMask, firstCellIndex: number): boolean {
    const visited = new Uint8Array(mask.cellCount);
    const queue = new Uint32Array(mask.cellCount);
    let totalCellCount = 0;
    for (let cellIndex = 0; cellIndex < mask.cellCount; cellIndex++) {
        if (hasCell(mask, cellIndex)) totalCellCount++;
    }
    if (totalCellCount === 0 || !hasCell(mask, firstCellIndex)) return false;

    let head = 0;
    let tail = 1;
    queue[0] = firstCellIndex;
    visited[firstCellIndex] = 1;
    while (head < tail) {
        const cellIndex = queue[head++]!;
        visitNeighbors(cellIndex, mask.width, mask.cellCount, (neighborIndex) => {
            if (visited[neighborIndex] !== 0 || !hasCell(mask, neighborIndex)) return;
            visited[neighborIndex] = 1;
            queue[tail++] = neighborIndex;
        });
    }
    return tail === totalCellCount;
}

function markExteriorReachable(
    reference: GridCellMask,
    isWall: (cellIndex: number) => boolean,
): Uint8Array {
    const reachable = new Uint8Array(reference.cellCount);
    const queue = new Uint32Array(reference.cellCount);
    let head = 0;
    let tail = 0;
    const enqueue = (cellIndex: number): void => {
        if (reachable[cellIndex] !== 0 || isWall(cellIndex)) return;
        reachable[cellIndex] = 1;
        queue[tail++] = cellIndex;
    };

    const topRowOffset = (reference.height - 1) * reference.width;
    for (let column = 0; column < reference.width; column++) {
        enqueue(column);
        enqueue(topRowOffset + column);
    }
    for (let row = 1; row + 1 < reference.height; row++) {
        const rowOffset = row * reference.width;
        enqueue(rowOffset);
        enqueue(rowOffset + reference.width - 1);
    }

    while (head < tail) {
        const cellIndex = queue[head++]!;
        visitNeighbors(cellIndex, reference.width, reference.cellCount, enqueue);
    }
    return reachable;
}

/**
 * 用“画线前后从世界边缘可达性的差集”识别本次新闭合的陆地区域。
 *
 * 水域参与外界可达性计算但不会进入结果；源区域既有的封闭孔洞在基线中
 * 已不可达，因此不会被一次无关画线静默纳入候选。
 */
export function findTerritoryEnclosure(
    input: TerritoryEnclosureInput,
): TerritoryEnclosureResult {
    validateCompatibleMasks(input);
    const { sourceComponent, barrier, landMask, startCellIndex, endCellIndex } = input;
    if (!hasCell(sourceComponent, startCellIndex)) {
        return invalid('start-outside-source-component');
    }
    if (!hasCell(sourceComponent, endCellIndex)) {
        return invalid('end-outside-source-component');
    }
    if (!hasCell(barrier, startCellIndex)) return invalid('barrier-misses-start');
    if (!hasCell(barrier, endCellIndex)) return invalid('barrier-misses-end');
    for (let cellIndex = 0; cellIndex < sourceComponent.cellCount; cellIndex++) {
        if (hasCell(sourceComponent, cellIndex) && !hasCell(landMask, cellIndex)) {
            return invalid('source-component-contains-water');
        }
    }
    if (!isSingleConnectedMask(sourceComponent, startCellIndex)) {
        return invalid('source-component-not-connected');
    }
    if (!isSingleConnectedMask(barrier, startCellIndex)) {
        return invalid('barrier-not-connected');
    }

    let leavesSourceComponent = false;
    for (let cellIndex = 0; cellIndex < barrier.cellCount; cellIndex++) {
        if (hasCell(barrier, cellIndex) && !hasCell(sourceComponent, cellIndex)) {
            leavesSourceComponent = true;
            break;
        }
    }
    if (!leavesSourceComponent) return invalid('stroke-does-not-leave-source-component');

    const baselineExterior = markExteriorReachable(
        landMask,
        (cellIndex) => hasCell(sourceComponent, cellIndex),
    );
    const finalExterior = markExteriorReachable(
        landMask,
        (cellIndex) => (
            hasCell(sourceComponent, cellIndex) || hasCell(barrier, cellIndex)
        ),
    );
    const bits = new Uint8Array(Math.ceil(landMask.cellCount / BITS_PER_BYTE));
    const cells: number[] = [];
    let interiorLandCellCount = 0;
    let boundaryLandCellCount = 0;

    for (let cellIndex = 0; cellIndex < landMask.cellCount; cellIndex++) {
        if (baselineExterior[cellIndex] === 0
            || finalExterior[cellIndex] !== 0
            || !hasCell(landMask, cellIndex)
            || hasCell(sourceComponent, cellIndex)) continue;
        addBit(bits, cellIndex);
        cells.push(cellIndex);
        if (hasCell(barrier, cellIndex)) {
            boundaryLandCellCount++;
        } else {
            interiorLandCellCount++;
        }
    }

    if (interiorLandCellCount === 0) return invalid('no-enclosed-land');
    return Object.freeze({
        status: 'valid',
        cells: Uint32Array.from(cells),
        bits,
        interiorLandCellCount,
        boundaryLandCellCount,
    });
}
