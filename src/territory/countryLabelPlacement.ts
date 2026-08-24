import type { Country, EntityId, NormalizedPoint } from '@/domain/model';
import type { TerritoryOwnershipGrid } from './ownershipGrid';

export interface CountryLabelPlacement {
    readonly countryId: EntityId;
    readonly name: string;
    readonly color: string;
    readonly point: NormalizedPoint;
    readonly bounds: Readonly<{
        minU: number;
        minV: number;
        maxU: number;
        maxV: number;
    }>;
    readonly cellCount: number;
}

export type CountryLabelDensity = 'low' | 'standard' | 'high';

const LABEL_DENSITY_RULES: Readonly<Record<CountryLabelDensity, Readonly<{
    relativeArea: number;
    limit: number;
    padding: number;
}>>> = Object.freeze({
    low: { relativeArea: 0.08, limit: 24, padding: 0.006 },
    standard: { relativeArea: 0.015, limit: 64, padding: 0.003 },
    high: { relativeArea: 0, limit: 200, padding: 0.001 },
});

function paddedBoundsOverlap(
    left: CountryLabelPlacement,
    right: CountryLabelPlacement,
    padding: number,
): boolean {
    return left.bounds.minU - padding < right.bounds.maxU + padding
        && left.bounds.maxU + padding > right.bounds.minU - padding
        && left.bounds.minV - padding < right.bounds.maxV + padding
        && left.bounds.maxV + padding > right.bounds.minV - padding;
}

/** 面积较大的国家优先；相邻标签保留安全间距，密度档位只影响显示、不改变布局来源。 */
export function filterCountryLabelPlacements(
    placements: readonly CountryLabelPlacement[],
    density: CountryLabelDensity,
): readonly CountryLabelPlacement[] {
    if (placements.length === 0) return Object.freeze([]);
    const rule = LABEL_DENSITY_RULES[density];
    const largest = Math.max(...placements.map((placement) => placement.cellCount));
    const candidates = [...placements]
        .filter((placement) => placement.cellCount >= largest * rule.relativeArea)
        .sort((a, b) => b.cellCount - a.cellCount || a.countryId.localeCompare(b.countryId));
    const accepted: CountryLabelPlacement[] = [];
    for (const candidate of candidates) {
        if (accepted.length >= rule.limit) break;
        if (accepted.some((item) => paddedBoundsOverlap(item, candidate, rule.padding))) continue;
        accepted.push(candidate);
    }
    return Object.freeze(accepted);
}

interface LabelRectangle {
    left: number;
    right: number;
    bottom: number;
    top: number;
    fittedHeight: number;
    centroidDistance: number;
}

function estimatedLabelAspect(name: string): number {
    let width = 1;
    for (const character of name) width += /[\u2E80-\u9FFF\uF900-\uFAFF]/u.test(character) ? 1 : 0.62;
    return Math.min(8, Math.max(1.5, width));
}

/**
 * 在每一行按国家分段运行直方图最大矩形算法。返回的矩形由同一国家的完整格子组成，
 * 渲染层只要把文字平面缩放进该矩形，整个标签就不会越过领土边界。
 */
export function calculateCountryLabelPlacements(
    ownership: TerritoryOwnershipGrid,
    countries: readonly Pick<Country, 'id' | 'name' | 'color'>[],
): readonly CountryLabelPlacement[] {
    const countryById = new Map(countries.map((country) => [country.id, country]));
    const counts = new Uint32Array(ownership.ownerIds.length);
    const columnSums = new Float64Array(ownership.ownerIds.length);
    const rowSums = new Float64Array(ownership.ownerIds.length);
    for (let cellIndex = 0; cellIndex < ownership.cellCount; cellIndex++) {
        const ownerIndex = ownership.ownerIndexByCell[cellIndex]!;
        if (ownerIndex === 0 || !countryById.has(ownership.ownerIds[ownerIndex]!)) continue;
        counts[ownerIndex] = counts[ownerIndex]! + 1;
        columnSums[ownerIndex] = columnSums[ownerIndex]! + cellIndex % ownership.width;
        rowSums[ownerIndex] = rowSums[ownerIndex]! + Math.floor(cellIndex / ownership.width);
    }
    const bestRectangles: Array<LabelRectangle | undefined> = new Array(ownership.ownerIds.length);
    const heights = new Uint32Array(ownership.width);
    const stack: number[] = [];
    const considerRectangle = (
        ownerIndex: number,
        left: number,
        right: number,
        bottom: number,
        top: number,
    ): void => {
        const country = countryById.get(ownership.ownerIds[ownerIndex]!);
        const count = counts[ownerIndex] ?? 0;
        if (!country || count === 0) return;
        const worldWidth = (right - left + 1) / ownership.width;
        const worldHeight = (top - bottom + 1) / ownership.height;
        const fittedHeight = Math.min(worldHeight, worldWidth / estimatedLabelAspect(country.name));
        const centroidColumn = columnSums[ownerIndex]! / count;
        const centroidRow = rowSums[ownerIndex]! / count;
        const centroidDistance = ((left + right) / 2 - centroidColumn) ** 2
            + ((bottom + top) / 2 - centroidRow) ** 2;
        const current = bestRectangles[ownerIndex];
        if (!current
            || fittedHeight > current.fittedHeight
            || (fittedHeight === current.fittedHeight && centroidDistance < current.centroidDistance)) {
            bestRectangles[ownerIndex] = {
                left,
                right,
                bottom,
                top,
                fittedHeight,
                centroidDistance,
            };
        }
    };
    for (let row = 0; row < ownership.height; row++) {
        const rowOffset = row * ownership.width;
        for (let column = 0; column < ownership.width; column++) {
            const cellIndex = rowOffset + column;
            const ownerIndex = ownership.ownerIndexByCell[cellIndex]!;
            const supportedOwner = ownerIndex !== 0 && countryById.has(ownership.ownerIds[ownerIndex]!);
            const sameOwnerBelow = row > 0
                && ownership.ownerIndexByCell[cellIndex - ownership.width] === ownerIndex;
            heights[column] = supportedOwner ? (sameOwnerBelow ? heights[column]! + 1 : 1) : 0;
        }
        let segmentStart = 0;
        while (segmentStart < ownership.width) {
            const ownerIndex = ownership.ownerIndexByCell[rowOffset + segmentStart]!;
            if (ownerIndex === 0 || !countryById.has(ownership.ownerIds[ownerIndex]!)) {
                segmentStart++;
                continue;
            }
            let segmentEnd = segmentStart + 1;
            while (segmentEnd < ownership.width
                && ownership.ownerIndexByCell[rowOffset + segmentEnd] === ownerIndex) segmentEnd++;
            stack.length = 0;
            for (let column = segmentStart; column <= segmentEnd; column++) {
                const currentHeight = column < segmentEnd ? heights[column]! : 0;
                while (stack.length > 0 && heights[stack[stack.length - 1]!]! > currentHeight) {
                    const poppedColumn = stack.pop()!;
                    const rectangleHeight = heights[poppedColumn]!;
                    const left = stack.length === 0 ? segmentStart : stack[stack.length - 1]! + 1;
                    considerRectangle(
                        ownerIndex,
                        left,
                        column - 1,
                        row - rectangleHeight + 1,
                        row,
                    );
                }
                if (column < segmentEnd
                    && (stack.length === 0 || heights[stack[stack.length - 1]!]! < currentHeight)) {
                    stack.push(column);
                }
            }
            segmentStart = segmentEnd;
        }
    }
    const result: CountryLabelPlacement[] = [];
    for (let ownerIndex = 1; ownerIndex < ownership.ownerIds.length; ownerIndex++) {
        const country = countryById.get(ownership.ownerIds[ownerIndex]!);
        const rectangle = bestRectangles[ownerIndex];
        if (!country || !rectangle) continue;
        const bounds = Object.freeze({
            minU: rectangle.left / ownership.width,
            minV: rectangle.bottom / ownership.height,
            maxU: (rectangle.right + 1) / ownership.width,
            maxV: (rectangle.top + 1) / ownership.height,
        });
        result.push(Object.freeze({
            countryId: country.id,
            name: country.name,
            color: country.color,
            point: Object.freeze({
                u: (bounds.minU + bounds.maxU) / 2,
                v: (bounds.minV + bounds.maxV) / 2,
            }),
            bounds,
            cellCount: counts[ownerIndex]!,
        }));
    }
    return Object.freeze(result);
}
