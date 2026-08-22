import type { EntityId, NormalizedPoint } from '@/domain/model';
import { encodeTerritoryCellSet } from './cellSet';
import { findTerritoryEnclosure } from './enclosure';
import type { TerritoryLandMask } from './landMask';
import type { TerritoryOwnershipGrid } from './ownershipGrid';
import {
    resolveTerritoryOverlaySource,
    territoryOverlaySourceInvalidMessage,
    type TerritoryOverlaySourceInvalidReason,
} from './overlaySource';
import { prepareTerritoryStroke } from './stroke';

export interface AffectedTerritoryOwner {
    readonly countryId: EntityId;
    readonly cellCount: number;
}

export type TerritoryOverlayCandidateInvalidReason =
    | TerritoryOverlaySourceInvalidReason
    | 'not-enough-points'
    | 'stroke-does-not-leave-source-component'
    | 'no-enclosed-territory';

export type TerritoryOverlayCandidateResult =
    | {
        readonly status: 'valid';
        readonly targetCountryId: EntityId;
        readonly sourceComponentId: string;
        readonly stroke: readonly NormalizedPoint[];
        readonly cells: Uint32Array;
        readonly affectedCells: ReturnType<typeof encodeTerritoryCellSet>;
        readonly previewBits: Uint8Array;
        readonly landCellCount: number;
        readonly waterCellCount: number;
        readonly affectedOwners: readonly AffectedTerritoryOwner[];
    }
    | {
        readonly status: 'invalid';
        readonly reason: TerritoryOverlayCandidateInvalidReason;
    };

function invalid(reason: TerritoryOverlayCandidateInvalidReason): TerritoryOverlayCandidateResult {
    return Object.freeze({ status: 'invalid', reason });
}

function validateCompatibleGrid(
    landMask: TerritoryLandMask,
    ownership: TerritoryOwnershipGrid,
): void {
    if (landMask.width !== ownership.width
        || landMask.height !== ownership.height
        || landMask.cellCount !== ownership.cellCount) {
        throw new RangeError('领土候选的地形与所有权格网尺寸必须一致');
    }
}

/** 计算一次后绘制覆盖候选，不修改所有权格网或事件日志。 */
export function calculateTerritoryOverlayCandidate(input: {
    readonly landMask: TerritoryLandMask;
    readonly ownership: TerritoryOwnershipGrid;
    readonly targetCountryId: EntityId;
    readonly stroke: readonly NormalizedPoint[];
}): TerritoryOverlayCandidateResult {
    validateCompatibleGrid(input.landMask, input.ownership);
    if (input.stroke.length < 2) return invalid('not-enough-points');
    const prepared = prepareTerritoryStroke(input.stroke);
    if (prepared.simplifiedPoints.length < 2) return invalid('not-enough-points');
    const source = resolveTerritoryOverlaySource({
        ownership: input.ownership,
        targetCountryId: input.targetCountryId,
        start: prepared.simplifiedPoints[0]!,
        end: prepared.simplifiedPoints.at(-1)!,
    });
    if (source.status === 'invalid') return invalid(source.reason);
    const enclosure = findTerritoryEnclosure({
        landMask: input.landMask,
        sourceComponent: source.sourceComponent,
        barrier: prepared.barrier,
        startCellIndex: source.startCellIndex,
        endCellIndex: source.endCellIndex,
    });
    if (enclosure.status === 'invalid') {
        if (enclosure.reason === 'stroke-does-not-leave-source-component'
            || enclosure.reason === 'no-enclosed-territory') {
            return invalid(enclosure.reason);
        }
        throw new Error(`领土覆盖候选内部状态不一致：${enclosure.reason}`);
    }

    const targetOwnerIndex = source.ownerIndex;
    const affectedCountByOwner = new Map<number, number>();
    for (const cellIndex of enclosure.cells) {
        const previousOwnerIndex = input.ownership.ownerIndexByCell[cellIndex]!;
        if (previousOwnerIndex === targetOwnerIndex) continue;
        affectedCountByOwner.set(
            previousOwnerIndex,
            (affectedCountByOwner.get(previousOwnerIndex) ?? 0) + 1,
        );
    }
    const affectedOwners = [...affectedCountByOwner]
        .map(([ownerIndex, cellCount]) => Object.freeze({
            countryId: input.ownership.ownerIds[ownerIndex]!,
            cellCount,
        }))
        .sort((left, right) => right.cellCount - left.cellCount
            || left.countryId.localeCompare(right.countryId));
    const landCellCount = enclosure.interiorLandCellCount + enclosure.boundaryLandCellCount;
    const waterCellCount = enclosure.interiorWaterCellCount + enclosure.boundaryWaterCellCount;

    return Object.freeze({
        status: 'valid',
        targetCountryId: input.targetCountryId,
        sourceComponentId: source.componentId,
        stroke: Object.freeze(prepared.simplifiedPoints.map((point) => Object.freeze({ ...point }))),
        cells: enclosure.cells,
        affectedCells: encodeTerritoryCellSet(enclosure.cells),
        previewBits: enclosure.bits,
        landCellCount,
        waterCellCount,
        affectedOwners: Object.freeze(affectedOwners),
    });
}

export function territoryOverlayCandidateInvalidMessage(
    reason: TerritoryOverlayCandidateInvalidReason,
): string {
    if (reason === 'not-enough-points') return '画线太短，无法形成领土覆盖';
    if (reason === 'stroke-does-not-leave-source-component') return '画线必须先离开目标国家领土再返回';
    if (reason === 'no-enclosed-territory') return '画线与原边境没有围出新增区域';
    return territoryOverlaySourceInvalidMessage(reason);
}
