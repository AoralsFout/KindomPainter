import { UNCLAIMED_COUNTRY_ID } from '@/domain/identity';
import type { EntityId } from '@/domain/model';
import { normalizeTerritoryPreviewColor } from './preview';

export const DEFAULT_TERRITORY_OWNERSHIP_ALPHA = 116;

export type TerritoryOwnershipSurface = 'land' | 'water';

export interface TerritoryOwnershipRenderInput {
    readonly width: number;
    readonly height: number;
    readonly ownerIds: readonly EntityId[];
    readonly ownerIndexByCell: Uint32Array;
    readonly landBits: Uint8Array;
    readonly ownerColors: readonly (string | null)[];
    readonly alpha?: number;
}

export interface TerritoryOwnershipPixelData {
    readonly width: number;
    readonly height: number;
    readonly data: Uint8Array;
    readonly visibleCellCount: number;
}

export interface TerritoryOwnershipRenderData {
    readonly land: TerritoryOwnershipPixelData;
    readonly water: TerritoryOwnershipPixelData;
    /** 每四个值依次为一条边界的 u1、v1、u2、v2。 */
    readonly boundaryUvSegments: Float32Array;
    readonly boundarySegmentCount: number;
}

function hasBit(bits: Uint8Array, cellIndex: number): boolean {
    return (bits[cellIndex >>> 3]! & (1 << (cellIndex & 7))) !== 0;
}

function validateInput(input: TerritoryOwnershipRenderInput): void {
    if (!Number.isSafeInteger(input.width) || input.width <= 0
        || !Number.isSafeInteger(input.height) || input.height <= 0) {
        throw new RangeError('领土渲染格网尺寸必须是正整数');
    }
    const cellCount = input.width * input.height;
    if (!Number.isSafeInteger(cellCount)
        || input.ownerIndexByCell.length !== cellCount
        || input.landBits.length !== Math.ceil(cellCount / 8)) {
        throw new RangeError('领土渲染数据必须匹配格网尺寸');
    }
    if (input.ownerIds.length === 0 || input.ownerIds[0] !== UNCLAIMED_COUNTRY_ID) {
        throw new TypeError('领土渲染所有权索引 0 必须是无主之地');
    }
    if (input.ownerColors.length !== input.ownerIds.length || input.ownerColors[0] !== null) {
        throw new TypeError('领土渲染颜色必须与所有权索引一一对应');
    }
    const alpha = input.alpha ?? DEFAULT_TERRITORY_OWNERSHIP_ALPHA;
    if (!Number.isSafeInteger(alpha) || alpha < 0 || alpha > 255) {
        throw new RangeError('领土填色透明度必须是 0 到 255 的整数');
    }
    for (let ownerIndex = 1; ownerIndex < input.ownerIds.length; ownerIndex++) {
        const color = input.ownerColors[ownerIndex];
        if (color === null || color === undefined) {
            throw new TypeError(`国家缺少领土颜色：${input.ownerIds[ownerIndex]}`);
        }
        normalizeTerritoryPreviewColor(color);
    }
    for (const ownerIndex of input.ownerIndexByCell) {
        if (ownerIndex >= input.ownerIds.length) {
            throw new RangeError(`领土渲染所有权索引不存在：${ownerIndex}`);
        }
    }
}

function parseOwnerColors(input: TerritoryOwnershipRenderInput): readonly (readonly [number, number, number] | null)[] {
    return input.ownerColors.map((color) => {
        if (color === null) return null;
        const normalized = normalizeTerritoryPreviewColor(color);
        return Object.freeze([
            Number.parseInt(normalized.slice(1, 3), 16),
            Number.parseInt(normalized.slice(3, 5), 16),
            Number.parseInt(normalized.slice(5, 7), 16),
        ] as const);
    });
}

function countBoundarySegments(input: TerritoryOwnershipRenderInput): number {
    const { width, height, ownerIndexByCell: owners } = input;
    let count = 0;
    for (let row = 0; row < height; row++) {
        const rowOffset = row * width;
        for (let edgeColumn = 0; edgeColumn <= width; edgeColumn++) {
            const left = edgeColumn === 0 ? 0 : owners[rowOffset + edgeColumn - 1]!;
            const right = edgeColumn === width ? 0 : owners[rowOffset + edgeColumn]!;
            if (left !== right && (left !== 0 || right !== 0)) count++;
        }
    }
    for (let edgeRow = 0; edgeRow <= height; edgeRow++) {
        const lowerOffset = (edgeRow - 1) * width;
        const upperOffset = edgeRow * width;
        for (let column = 0; column < width; column++) {
            const lower = edgeRow === 0 ? 0 : owners[lowerOffset + column]!;
            const upper = edgeRow === height ? 0 : owners[upperOffset + column]!;
            if (lower !== upper && (lower !== 0 || upper !== 0)) count++;
        }
    }
    return count;
}

function createBoundarySegments(
    input: TerritoryOwnershipRenderInput,
    segmentCount: number,
): Float32Array {
    const { width, height, ownerIndexByCell: owners } = input;
    const segments = new Float32Array(segmentCount * 4);
    let offset = 0;
    const write = (u1: number, v1: number, u2: number, v2: number): void => {
        segments[offset++] = u1;
        segments[offset++] = v1;
        segments[offset++] = u2;
        segments[offset++] = v2;
    };

    for (let row = 0; row < height; row++) {
        const rowOffset = row * width;
        for (let edgeColumn = 0; edgeColumn <= width; edgeColumn++) {
            const left = edgeColumn === 0 ? 0 : owners[rowOffset + edgeColumn - 1]!;
            const right = edgeColumn === width ? 0 : owners[rowOffset + edgeColumn]!;
            if (left === right || (left === 0 && right === 0)) continue;
            write(edgeColumn / width, row / height, edgeColumn / width, (row + 1) / height);
        }
    }
    for (let edgeRow = 0; edgeRow <= height; edgeRow++) {
        const lowerOffset = (edgeRow - 1) * width;
        const upperOffset = edgeRow * width;
        for (let column = 0; column < width; column++) {
            const lower = edgeRow === 0 ? 0 : owners[lowerOffset + column]!;
            const upper = edgeRow === height ? 0 : owners[upperOffset + column]!;
            if (lower === upper || (lower === 0 && upper === 0)) continue;
            write(column / width, edgeRow / height, (column + 1) / width, edgeRow / height);
        }
    }
    return segments;
}

export function createTerritoryOwnershipRenderData(
    input: TerritoryOwnershipRenderInput,
): TerritoryOwnershipRenderData {
    validateInput(input);
    const alpha = input.alpha ?? DEFAULT_TERRITORY_OWNERSHIP_ALPHA;
    const colors = parseOwnerColors(input);
    const cellCount = input.width * input.height;
    const landData = new Uint8Array(cellCount * 4);
    const waterData = new Uint8Array(cellCount * 4);
    let landVisibleCellCount = 0;
    let waterVisibleCellCount = 0;

    for (let cellIndex = 0; cellIndex < cellCount; cellIndex++) {
        const ownerIndex = input.ownerIndexByCell[cellIndex]!;
        if (ownerIndex === 0) continue;
        const color = colors[ownerIndex]!;
        const target = hasBit(input.landBits, cellIndex) ? landData : waterData;
        const offset = cellIndex * 4;
        target[offset] = color[0];
        target[offset + 1] = color[1];
        target[offset + 2] = color[2];
        target[offset + 3] = alpha;
        if (target === landData) landVisibleCellCount++;
        else waterVisibleCellCount++;
    }

    const boundarySegmentCount = countBoundarySegments(input);
    return Object.freeze({
        land: Object.freeze({
            width: input.width,
            height: input.height,
            data: landData,
            visibleCellCount: landVisibleCellCount,
        }),
        water: Object.freeze({
            width: input.width,
            height: input.height,
            data: waterData,
            visibleCellCount: waterVisibleCellCount,
        }),
        boundaryUvSegments: createBoundarySegments(input, boundarySegmentCount),
        boundarySegmentCount,
    });
}
