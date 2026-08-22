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
    | 'source-component-not-connected'
    | 'barrier-not-connected'
    | 'stroke-does-not-leave-source-component'
    | 'no-enclosed-territory';

export type TerritoryEnclosureResult =
    | {
        readonly status: 'valid';
        readonly cells: Uint32Array;
        readonly bits: Uint8Array;
        /** 不含画线屏障自身的新增陆地单元数。 */
        readonly interiorLandCellCount: number;
        /** 位于画线屏障上的新增陆地单元数。 */
        readonly boundaryLandCellCount: number;
        /** 不含画线屏障自身的新增水域单元数。 */
        readonly interiorWaterCellCount: number;
        /** 位于画线屏障上的新增水域单元数。 */
        readonly boundaryWaterCellCount: number;
    }
    | {
        readonly status: 'invalid';
        readonly reason: TerritoryEnclosureInvalidReason;
    };

export type InternalTerritoryEnclosureInvalidReason =
    | 'source-component-empty'
    | 'source-component-not-connected'
    | 'barrier-empty'
    | 'barrier-not-connected'
    | 'stroke-leaves-source-component'
    | 'no-enclosed-territory'
    | 'no-land-in-enclosure'
    | 'encloses-non-source-territory';

export type InternalTerritoryEnclosureResult =
    | {
        readonly status: 'valid';
        readonly cells: Uint32Array;
        readonly bits: Uint8Array;
        readonly interiorLandCellCount: number;
        readonly boundaryLandCellCount: number;
        readonly interiorWaterCellCount: number;
        readonly boundaryWaterCellCount: number;
    }
    | {
        readonly status: 'invalid';
        readonly reason: InternalTerritoryEnclosureInvalidReason;
    };

const BITS_PER_BYTE = 8;

function invalid(reason: TerritoryEnclosureInvalidReason): TerritoryEnclosureResult {
    return Object.freeze({ status: 'invalid', reason });
}

function invalidInternal(
    reason: InternalTerritoryEnclosureInvalidReason,
): InternalTerritoryEnclosureResult {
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

function validateInternalMasks(
    landMask: GridCellMask,
    sourceComponent: GridCellMask,
    barrier: GridCellMask,
): void {
    validateMask(landMask, '陆地掩码');
    validateMask(sourceComponent, '无主源连通区域');
    validateMask(barrier, '建国闭环屏障');
    for (const mask of [sourceComponent, barrier]) {
        if (mask.width !== landMask.width
            || mask.height !== landMask.height
            || mask.cellCount !== landMask.cellCount) {
            throw new RangeError('内部圈选输入格网尺寸必须一致');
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
 * 用“画线前后从世界边缘可达性的差集”识别本次新闭合的领土区域。
 *
 * 水陆地形都可以拥有归属并进入结果；源区域既有的封闭孔洞在基线中已
 * 不可达，因此不会被一次无关画线静默纳入候选。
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
    let interiorWaterCellCount = 0;
    let boundaryWaterCellCount = 0;

    for (let cellIndex = 0; cellIndex < landMask.cellCount; cellIndex++) {
        if (baselineExterior[cellIndex] === 0
            || finalExterior[cellIndex] !== 0
            || hasCell(sourceComponent, cellIndex)) continue;
        addBit(bits, cellIndex);
        cells.push(cellIndex);
        const isLand = hasCell(landMask, cellIndex);
        const isBoundary = hasCell(barrier, cellIndex);
        if (isLand && isBoundary) boundaryLandCellCount++;
        else if (isLand) interiorLandCellCount++;
        else if (isBoundary) boundaryWaterCellCount++;
        else interiorWaterCellCount++;
    }

    if (interiorLandCellCount + interiorWaterCellCount === 0) {
        return invalid('no-enclosed-territory');
    }
    return Object.freeze({
        status: 'valid',
        cells: Uint32Array.from(cells),
        bits,
        interiorLandCellCount,
        boundaryLandCellCount,
        interiorWaterCellCount,
        boundaryWaterCellCount,
    });
}

/**
 * 在一个无主连通区域内部，用闭合屏障圈出新国家的首次领土。
 *
 * 屏障和全部候选水陆单元都必须属于同一无主区域；这使该操作可以在任意
 * 历史时点使用，同时不会借“创建国家”覆盖既有国家。建国结果至少需要
 * 一个陆地单元，防止创建纯海洋国家。
 */
export function findInternalTerritoryEnclosure(input: {
    readonly landMask: GridCellMask;
    readonly sourceComponent: GridCellMask;
    readonly closedBarrier: GridCellMask;
}): InternalTerritoryEnclosureResult {
    const { landMask, sourceComponent, closedBarrier } = input;
    validateInternalMasks(landMask, sourceComponent, closedBarrier);

    let firstSourceCell = -1;
    let firstBarrierCell = -1;
    for (let cellIndex = 0; cellIndex < landMask.cellCount; cellIndex++) {
        const source = hasCell(sourceComponent, cellIndex);
        const barrier = hasCell(closedBarrier, cellIndex);
        if (source && firstSourceCell < 0) firstSourceCell = cellIndex;
        if (barrier && firstBarrierCell < 0) firstBarrierCell = cellIndex;
        if (barrier && !source) {
            return invalidInternal('stroke-leaves-source-component');
        }
    }
    if (firstSourceCell < 0) return invalidInternal('source-component-empty');
    if (!isSingleConnectedMask(sourceComponent, firstSourceCell)) {
        return invalidInternal('source-component-not-connected');
    }
    if (firstBarrierCell < 0) return invalidInternal('barrier-empty');
    if (!isSingleConnectedMask(closedBarrier, firstBarrierCell)) {
        return invalidInternal('barrier-not-connected');
    }

    const exterior = markExteriorReachable(
        landMask,
        (cellIndex) => hasCell(closedBarrier, cellIndex),
    );
    const bits = new Uint8Array(Math.ceil(landMask.cellCount / BITS_PER_BYTE));
    const cells: number[] = [];
    let interiorLandCellCount = 0;
    let boundaryLandCellCount = 0;
    let interiorWaterCellCount = 0;
    let boundaryWaterCellCount = 0;

    for (let cellIndex = 0; cellIndex < landMask.cellCount; cellIndex++) {
        if (exterior[cellIndex] !== 0) continue;
        if (!hasCell(sourceComponent, cellIndex)) {
            return invalidInternal('encloses-non-source-territory');
        }
        addBit(bits, cellIndex);
        cells.push(cellIndex);
        const isLand = hasCell(landMask, cellIndex);
        const isBoundary = hasCell(closedBarrier, cellIndex);
        if (isLand && isBoundary) boundaryLandCellCount++;
        else if (isLand) interiorLandCellCount++;
        else if (isBoundary) boundaryWaterCellCount++;
        else interiorWaterCellCount++;
    }

    if (interiorLandCellCount + interiorWaterCellCount === 0) {
        return invalidInternal('no-enclosed-territory');
    }
    if (interiorLandCellCount + boundaryLandCellCount === 0) {
        return invalidInternal('no-land-in-enclosure');
    }
    return Object.freeze({
        status: 'valid',
        cells: Uint32Array.from(cells),
        bits,
        interiorLandCellCount,
        boundaryLandCellCount,
        interiorWaterCellCount,
        boundaryWaterCellCount,
    });
}
