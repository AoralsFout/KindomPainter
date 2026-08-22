import type { Country, EntityId, TimelineEvent, WorldDate } from '@/domain/model';
import { sortTimelineEvents } from '@/domain/timeline';
import { TERRITORY_GRID_CELL_COUNT } from './gridConfig';
import { replayTerritoryOwnershipAtCursor } from './ownershipReplay';

export interface CountryTerritorySummary {
    readonly countryId: EntityId;
    readonly landCellCount: number;
    readonly waterCellCount: number;
    readonly totalCellCount: number;
}

function isLand(landBits: Uint8Array, cellIndex: number): boolean {
    return (landBits[cellIndex >>> 3]! & (1 << (cellIndex & 7))) !== 0;
}

/** 从可见历史中寻找国家最早的建国覆盖；后续改名不改变这一历史时间。 */
export function findCountryFoundationDate(
    countryId: EntityId,
    visibleEvents: readonly TimelineEvent[],
): WorldDate | null {
    for (const event of sortTimelineEvents(visibleEvents)) {
        if (!event.tags.includes('建国') || !event.relatedCountryIds.includes(countryId)) continue;
        if (event.changes.some((change) => (
            change.type === 'territory-overlay' && change.targetCountryId === countryId
        ))) return Object.freeze({ ...event.at });
    }
    return null;
}

/** 按指定年份回放所有权并统计每个国家的当前水陆格网面积。 */
export function summarizeCountryTerritories(
    countries: readonly Country[],
    visibleEvents: readonly TimelineEvent[],
    date: WorldDate,
    landBits: Uint8Array,
    eventId: EntityId | null = null,
): readonly CountryTerritorySummary[] {
    if (landBits.length !== Math.ceil(TERRITORY_GRID_CELL_COUNT / 8)) {
        throw new RangeError('国家面积统计的陆地位图必须匹配固定领土格网');
    }
    const ownership = replayTerritoryOwnershipAtCursor(countries, visibleEvents, date, eventId);
    const landCounts = new Uint32Array(ownership.ownerIds.length);
    const waterCounts = new Uint32Array(ownership.ownerIds.length);
    for (let cellIndex = 0; cellIndex < ownership.cellCount; cellIndex++) {
        const ownerIndex = ownership.ownerIndexByCell[cellIndex]!;
        if (ownerIndex === 0) continue;
        if (isLand(landBits, cellIndex)) {
            landCounts[ownerIndex] = landCounts[ownerIndex]! + 1;
        } else {
            waterCounts[ownerIndex] = waterCounts[ownerIndex]! + 1;
        }
    }
    const ownerIndexById = new Map(
        ownership.ownerIds.map((ownerId, ownerIndex) => [ownerId, ownerIndex]),
    );
    return Object.freeze(countries.map((country) => {
        const ownerIndex = ownerIndexById.get(country.id)!;
        const landCellCount = landCounts[ownerIndex]!;
        const waterCellCount = waterCounts[ownerIndex]!;
        return Object.freeze({
            countryId: country.id,
            landCellCount,
            waterCellCount,
            totalCellCount: landCellCount + waterCellCount,
        });
    }));
}
