import type { TerritoryLandMask } from './landMask';

export interface BinaryCellSource {
    readonly width: number;
    readonly height: number;
    readonly cellCount: number;
    isIncluded(cellIndex: number): boolean;
}

export interface TerritoryComponentBounds {
    readonly minColumn: number;
    readonly maxColumn: number;
    readonly minRow: number;
    readonly maxRow: number;
}

export interface TerritoryConnectedComponent {
    /** 当前二值格网内的派生编号；拓扑变化后不得作为持久身份使用。 */
    readonly label: number;
    readonly firstCellIndex: number;
    readonly cellCount: number;
    readonly bounds: TerritoryComponentBounds;
}

export interface TerritoryConnectedComponentMap {
    readonly width: number;
    readonly height: number;
    readonly cellCount: number;
    /** 0 表示未包含单元，其余值对应 components[label - 1]。 */
    readonly labels: Uint32Array;
    readonly components: readonly TerritoryConnectedComponent[];
}

function validateSource(source: BinaryCellSource): void {
    if (!Number.isSafeInteger(source.width) || source.width <= 0
        || !Number.isSafeInteger(source.height) || source.height <= 0
        || !Number.isSafeInteger(source.cellCount) || source.cellCount <= 0
        || source.width * source.height !== source.cellCount) {
        throw new RangeError('连通分量格网尺寸无效');
    }
    if (source.cellCount > 0xffffffff) {
        throw new RangeError('连通分量格网超出 Uint32 索引容量');
    }
}

/**
 * 标记二值格网的四邻域连通分量。
 *
 * 扫描顺序为从左下开始的行优先顺序，因此相同输入始终得到相同编号。
 * 对角接触不视为连通。
 */
export function labelConnectedComponents4(
    source: BinaryCellSource,
): TerritoryConnectedComponentMap {
    validateSource(source);

    const labels = new Uint32Array(source.cellCount);
    const queue = new Uint32Array(source.cellCount);
    const components: TerritoryConnectedComponent[] = [];

    for (let firstCellIndex = 0; firstCellIndex < source.cellCount; firstCellIndex++) {
        if (labels[firstCellIndex] !== 0 || !source.isIncluded(firstCellIndex)) continue;

        const label = components.length + 1;
        let head = 0;
        let tail = 1;
        queue[0] = firstCellIndex;
        labels[firstCellIndex] = label;

        const firstColumn = firstCellIndex % source.width;
        const firstRow = Math.floor(firstCellIndex / source.width);
        let minColumn = firstColumn;
        let maxColumn = firstColumn;
        let minRow = firstRow;
        let maxRow = firstRow;

        while (head < tail) {
            const cellIndex = queue[head++]!;
            const column = cellIndex % source.width;
            const row = Math.floor(cellIndex / source.width);

            if (column < minColumn) minColumn = column;
            if (column > maxColumn) maxColumn = column;
            if (row < minRow) minRow = row;
            if (row > maxRow) maxRow = row;

            const tryEnqueue = (neighborIndex: number): void => {
                if (labels[neighborIndex] !== 0 || !source.isIncluded(neighborIndex)) return;
                labels[neighborIndex] = label;
                queue[tail++] = neighborIndex;
            };

            if (column > 0) tryEnqueue(cellIndex - 1);
            if (column + 1 < source.width) tryEnqueue(cellIndex + 1);
            if (row > 0) tryEnqueue(cellIndex - source.width);
            if (row + 1 < source.height) tryEnqueue(cellIndex + source.width);
        }

        components.push(Object.freeze({
            label,
            firstCellIndex,
            cellCount: tail,
            bounds: Object.freeze({ minColumn, maxColumn, minRow, maxRow }),
        }));
    }

    return Object.freeze({
        width: source.width,
        height: source.height,
        cellCount: source.cellCount,
        labels,
        components: Object.freeze(components),
    });
}

export function labelLandComponents(
    mask: TerritoryLandMask,
): TerritoryConnectedComponentMap {
    const expectedByteCount = Math.ceil(mask.cellCount / 8);
    if (mask.bits.length !== expectedByteCount) {
        throw new RangeError(`陆地掩码字节数无效：${mask.bits.length}`);
    }
    return labelConnectedComponents4({
        width: mask.width,
        height: mask.height,
        cellCount: mask.cellCount,
        isIncluded(cellIndex) {
            return (mask.bits[cellIndex >>> 3]! & (1 << (cellIndex & 7))) !== 0;
        },
    });
}

export function connectedComponentAt(
    map: TerritoryConnectedComponentMap,
    cellIndex: number,
): TerritoryConnectedComponent | null {
    if (!Number.isSafeInteger(cellIndex) || cellIndex < 0 || cellIndex >= map.cellCount) {
        throw new RangeError(`连通分量格网索引越界：${cellIndex}`);
    }
    const label = map.labels[cellIndex]!;
    return label === 0 ? null : map.components[label - 1]!;
}
