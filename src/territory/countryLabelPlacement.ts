import type { Country, EntityId, NormalizedPoint } from '@/domain/model';
import type { TerritoryOwnershipGrid } from './ownershipGrid';

export interface CountryLabelPlacement {
    readonly countryId: EntityId;
    readonly name: string;
    readonly color: string;
    readonly point: NormalizedPoint;
    readonly cellCount: number;
}

/** 先求领土重心，再选择离重心最近的真实所属格，保证标签一定落在本国领土上。 */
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
    const bestCells = new Int32Array(ownership.ownerIds.length);
    bestCells.fill(-1);
    const bestDistances = new Float64Array(ownership.ownerIds.length);
    bestDistances.fill(Number.POSITIVE_INFINITY);
    for (let cellIndex = 0; cellIndex < ownership.cellCount; cellIndex++) {
        const ownerIndex = ownership.ownerIndexByCell[cellIndex]!;
        const count = counts[ownerIndex] ?? 0;
        if (ownerIndex === 0 || count === 0) continue;
        const column = cellIndex % ownership.width;
        const row = Math.floor(cellIndex / ownership.width);
        const distance = (column - columnSums[ownerIndex]! / count) ** 2
            + (row - rowSums[ownerIndex]! / count) ** 2;
        if (distance < bestDistances[ownerIndex]!) {
            bestDistances[ownerIndex] = distance;
            bestCells[ownerIndex] = cellIndex;
        }
    }
    const result: CountryLabelPlacement[] = [];
    for (let ownerIndex = 1; ownerIndex < ownership.ownerIds.length; ownerIndex++) {
        const country = countryById.get(ownership.ownerIds[ownerIndex]!);
        const cellIndex = bestCells[ownerIndex]!;
        if (!country || cellIndex < 0) continue;
        const column = cellIndex % ownership.width;
        const row = Math.floor(cellIndex / ownership.width);
        result.push(Object.freeze({
            countryId: country.id,
            name: country.name,
            color: country.color,
            point: Object.freeze({
                u: (column + 0.5) / ownership.width,
                v: (row + 0.5) / ownership.height,
            }),
            cellCount: counts[ownerIndex]!,
        }));
    }
    return Object.freeze(result);
}
