import { UNCLAIMED_COUNTRY_ID } from '@/domain/identity';
import type { CompressedCellSet, NormalizedPoint } from '@/domain/model';
import { encodeTerritoryCellSet } from './cellSet';
import { labelConnectedComponents4 } from './connectedComponents';
import {
    findInternalTerritoryEnclosure,
    type GridCellMask,
} from './enclosure';
import { normalizedPointToTerritoryCellIndex } from './gridCoordinates';
import {
    prepareInternalCountryStroke,
    type InternalCountryStrokeOptions,
} from './internalCountryStroke';
import type { TerritoryLandMask } from './landMask';
import {
    UNCLAIMED_OWNER_INDEX,
    type TerritoryOwnershipGrid,
    validateTerritoryOwnershipGrid,
} from './ownershipGrid';

export type NewCountryCandidateInvalidReason =
    | 'not-enough-points'
    | 'start-outside-map'
    | 'end-outside-map'
    | 'stroke-outside-map'
    | 'start-on-water'
    | 'end-on-water'
    | 'start-not-unclaimed'
    | 'end-not-unclaimed'
    | 'different-unclaimed-components'
    | 'endpoints-too-far'
    | 'degenerate-stroke'
    | 'stroke-crosses-water'
    | 'stroke-crosses-claimed-land'
    | 'stroke-leaves-source-component'
    | 'no-enclosed-land'
    | 'encloses-non-source-land';

export type NewCountryCandidateResult =
    | {
        readonly status: 'valid';
        /** 当前状态的来源描述，不是跨历史稳定的组件身份。 */
        readonly sourceComponentId: string;
        readonly sourceComponentFirstCellIndex: number;
        readonly sourceComponentCellCount: number;
        readonly stroke: readonly NormalizedPoint[];
        readonly cells: Uint32Array;
        readonly previewBits: Uint8Array;
        readonly affectedCells: CompressedCellSet;
    }
    | {
        readonly status: 'invalid';
        readonly reason: NewCountryCandidateInvalidReason;
    };

export interface NewCountryCandidateInput {
    readonly landMask: TerritoryLandMask;
    readonly ownership: TerritoryOwnershipGrid;
    readonly stroke: readonly NormalizedPoint[];
    readonly strokeOptions?: InternalCountryStrokeOptions;
}

function invalid(reason: NewCountryCandidateInvalidReason): NewCountryCandidateResult {
    return Object.freeze({ status: 'invalid', reason });
}

function hasBit(bits: Uint8Array, cellIndex: number): boolean {
    return (bits[cellIndex >>> 3]! & (1 << (cellIndex & 7))) !== 0;
}

function isPointInsideMap(point: NormalizedPoint): boolean {
    return Number.isFinite(point.u)
        && Number.isFinite(point.v)
        && point.u >= 0
        && point.u <= 1
        && point.v >= 0
        && point.v <= 1;
}

function validateFixedInputs(
    landMask: TerritoryLandMask,
    ownership: TerritoryOwnershipGrid,
): void {
    validateTerritoryOwnershipGrid(ownership);
    if (landMask.width !== ownership.width
        || landMask.height !== ownership.height
        || landMask.cellCount !== ownership.cellCount
        || landMask.bits.length !== Math.ceil(landMask.cellCount / 8)) {
        throw new RangeError('新国家候选输入必须匹配固定领土格网');
    }
}

/** 计算任意时点同一无主连通区内部闭合圈选的新国家候选。 */
export function calculateNewCountryCandidate(
    input: NewCountryCandidateInput,
): NewCountryCandidateResult {
    const { landMask, ownership, stroke } = input;
    validateFixedInputs(landMask, ownership);
    if (stroke.length < 3) return invalid('not-enough-points');
    const firstPoint = stroke[0]!;
    const lastPoint = stroke.at(-1)!;
    if (!isPointInsideMap(firstPoint)) return invalid('start-outside-map');
    if (!isPointInsideMap(lastPoint)) return invalid('end-outside-map');
    if (stroke.slice(1, -1).some((point) => !isPointInsideMap(point))) {
        return invalid('stroke-outside-map');
    }

    const startCellIndex = normalizedPointToTerritoryCellIndex(firstPoint)!;
    const endCellIndex = normalizedPointToTerritoryCellIndex(lastPoint)!;
    if (!hasBit(landMask.bits, startCellIndex)) return invalid('start-on-water');
    if (!hasBit(landMask.bits, endCellIndex)) return invalid('end-on-water');
    if (ownership.ownerIndexByCell[startCellIndex] !== UNCLAIMED_OWNER_INDEX) {
        return invalid('start-not-unclaimed');
    }
    if (ownership.ownerIndexByCell[endCellIndex] !== UNCLAIMED_OWNER_INDEX) {
        return invalid('end-not-unclaimed');
    }

    const unclaimedComponents = labelConnectedComponents4({
        width: landMask.width,
        height: landMask.height,
        cellCount: landMask.cellCount,
        isIncluded(cellIndex) {
            return hasBit(landMask.bits, cellIndex)
                && ownership.ownerIndexByCell[cellIndex] === UNCLAIMED_OWNER_INDEX;
        },
    });
    const sourceLabel = unclaimedComponents.labels[startCellIndex]!;
    if (sourceLabel === 0 || unclaimedComponents.labels[endCellIndex] !== sourceLabel) {
        return invalid('different-unclaimed-components');
    }

    const prepared = prepareInternalCountryStroke(stroke, input.strokeOptions);
    if (prepared.status === 'invalid') return invalid(prepared.reason);

    for (const cellIndex of prepared.closedBarrier.cells) {
        if (!hasBit(landMask.bits, cellIndex)) return invalid('stroke-crosses-water');
        if (ownership.ownerIndexByCell[cellIndex] !== UNCLAIMED_OWNER_INDEX) {
            return invalid('stroke-crosses-claimed-land');
        }
        if (unclaimedComponents.labels[cellIndex] !== sourceLabel) {
            return invalid('stroke-leaves-source-component');
        }
    }

    const sourceBits = new Uint8Array(landMask.bits.length);
    for (let cellIndex = 0; cellIndex < landMask.cellCount; cellIndex++) {
        if (unclaimedComponents.labels[cellIndex] !== sourceLabel) continue;
        sourceBits[cellIndex >>> 3] = sourceBits[cellIndex >>> 3]!
            | (1 << (cellIndex & 7));
    }
    const sourceComponent: GridCellMask = {
        width: landMask.width,
        height: landMask.height,
        cellCount: landMask.cellCount,
        bits: sourceBits,
    };
    const enclosure = findInternalTerritoryEnclosure({
        landMask,
        sourceComponent,
        closedBarrier: prepared.closedBarrier,
    });
    if (enclosure.status === 'invalid') {
        if (enclosure.reason === 'no-enclosed-territory'
            || enclosure.reason === 'no-land-in-enclosure') return invalid('no-enclosed-land');
        if (enclosure.reason === 'encloses-non-source-territory') {
            return invalid('encloses-non-source-land');
        }
        if (enclosure.reason === 'stroke-leaves-source-component') return invalid(enclosure.reason);
        throw new Error(`新国家候选内部状态不一致：${enclosure.reason}`);
    }

    const component = unclaimedComponents.components[sourceLabel - 1]!;
    const affectedCells = encodeTerritoryCellSet(enclosure.cells);
    return Object.freeze({
        status: 'valid',
        sourceComponentId: `component:${UNCLAIMED_COUNTRY_ID}:${component.firstCellIndex}`,
        sourceComponentFirstCellIndex: component.firstCellIndex,
        sourceComponentCellCount: component.cellCount,
        stroke: Object.freeze(prepared.simplifiedPoints.map((point) => ({ ...point }))),
        cells: enclosure.cells,
        previewBits: enclosure.bits,
        affectedCells,
    });
}
