import type { EntityId, NormalizedPoint } from '@/domain/model';
import { labelConnectedComponents4 } from './connectedComponents';
import { normalizedPointToTerritoryCellIndex } from './gridCoordinates';
import type { GridCellMask } from './enclosure';
import type { TerritoryOwnershipGrid } from './ownershipGrid';
import { validateTerritoryOwnershipGrid } from './ownershipGrid';

export type TerritoryOverlaySourceInvalidReason =
    | 'target-owner-missing'
    | 'start-outside-map'
    | 'end-outside-map'
    | 'start-outside-target'
    | 'end-outside-target'
    | 'end-in-different-component';

export type TerritoryOverlaySourceResult =
    | {
        readonly status: 'valid';
        readonly targetCountryId: EntityId;
        readonly ownerIndex: number;
        readonly componentId: string;
        readonly componentFirstCellIndex: number;
        readonly componentCellCount: number;
        readonly startCellIndex: number;
        readonly endCellIndex: number;
        readonly sourceComponent: GridCellMask;
    }
    | {
        readonly status: 'invalid';
        readonly reason: TerritoryOverlaySourceInvalidReason;
    };

function invalid(reason: TerritoryOverlaySourceInvalidReason): TerritoryOverlaySourceResult {
    return Object.freeze({ status: 'invalid', reason });
}

/**
 * 解析普通领土覆盖的源连通区域。
 *
 * 水陆统一按四邻域所有权连接；派生编号只在本次计算中使用，持久化身份以
 * 目标国家 ID 与该分量的确定性首格索引组成。
 */
export function resolveTerritoryOverlaySource(input: {
    readonly ownership: TerritoryOwnershipGrid;
    readonly targetCountryId: EntityId;
    readonly start: NormalizedPoint;
    readonly end: NormalizedPoint;
}): TerritoryOverlaySourceResult {
    validateTerritoryOwnershipGrid(input.ownership);
    const ownerIndex = input.ownership.ownerIds.indexOf(input.targetCountryId);
    if (ownerIndex < 0) return invalid('target-owner-missing');
    const startCellIndex = normalizedPointToTerritoryCellIndex(input.start);
    if (startCellIndex === null) return invalid('start-outside-map');
    const endCellIndex = normalizedPointToTerritoryCellIndex(input.end);
    if (endCellIndex === null) return invalid('end-outside-map');
    if (input.ownership.ownerIndexByCell[startCellIndex] !== ownerIndex) {
        return invalid('start-outside-target');
    }
    if (input.ownership.ownerIndexByCell[endCellIndex] !== ownerIndex) {
        return invalid('end-outside-target');
    }

    const components = labelConnectedComponents4({
        width: input.ownership.width,
        height: input.ownership.height,
        cellCount: input.ownership.cellCount,
        isIncluded: (cellIndex) => input.ownership.ownerIndexByCell[cellIndex] === ownerIndex,
    });
    const sourceLabel = components.labels[startCellIndex]!;
    if (sourceLabel === 0 || components.labels[endCellIndex] !== sourceLabel) {
        return invalid('end-in-different-component');
    }
    const component = components.components[sourceLabel - 1]!;
    const bits = new Uint8Array(Math.ceil(input.ownership.cellCount / 8));
    for (let cellIndex = 0; cellIndex < input.ownership.cellCount; cellIndex++) {
        if (components.labels[cellIndex] !== sourceLabel) continue;
        bits[cellIndex >>> 3] = bits[cellIndex >>> 3]! | (1 << (cellIndex & 7));
    }

    return Object.freeze({
        status: 'valid',
        targetCountryId: input.targetCountryId,
        ownerIndex,
        componentId: `component:${input.targetCountryId}:${component.firstCellIndex}`,
        componentFirstCellIndex: component.firstCellIndex,
        componentCellCount: component.cellCount,
        startCellIndex,
        endCellIndex,
        sourceComponent: Object.freeze({
            width: input.ownership.width,
            height: input.ownership.height,
            cellCount: input.ownership.cellCount,
            bits,
        }),
    });
}

export function territoryOverlaySourceInvalidMessage(
    reason: TerritoryOverlaySourceInvalidReason,
): string {
    switch (reason) {
        case 'target-owner-missing': return '目标国家不存在于当前领土状态';
        case 'start-outside-map': return '请从地图地形内开始画线';
        case 'end-outside-map': return '请在地图地形内结束画线';
        case 'start-outside-target': return '起点必须位于目标国家当前领土内';
        case 'end-outside-target': return '终点必须回到目标国家当前领土内';
        case 'end-in-different-component': return '起点和终点必须属于目标国家的同一片连通领土';
    }
}
