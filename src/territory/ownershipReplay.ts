import { UNCLAIMED_COUNTRY_ID } from '@/domain/identity';
import type { Country, TimelineEvent, WorldDate } from '@/domain/model';
import { compareWorldDates, sortTimelineEvents } from '@/domain/timeline';
import { decodeTerritoryCellSet } from './cellSet';
import {
    createTerritoryOwnershipGrid,
    type TerritoryOwnershipGrid,
} from './ownershipGrid';
import { TERRITORY_GRID_CELL_COUNT } from './gridConfig';

/**
 * 回放一个已解析可见事件序列在指定日期前（含当年）的领土覆盖。
 * 分支祖先可见性由后续 E-01 提供；本函数只负责确定性的覆盖顺序与格网结果。
 */
export function replayTerritoryOwnership(
    countries: readonly Country[],
    visibleEvents: readonly TimelineEvent[],
    date: WorldDate,
): TerritoryOwnershipGrid {
    const ownerIds = [UNCLAIMED_COUNTRY_ID, ...countries.map((country) => country.id)];
    const ownerIndexById = new Map(ownerIds.map((ownerId, index) => [ownerId, index]));
    if (ownerIndexById.size !== ownerIds.length) {
        throw new TypeError('领土回放的国家 ID 必须唯一且不能包含保留无主地 ID');
    }
    const ownerIndexByCell = new Uint32Array(TERRITORY_GRID_CELL_COUNT);

    for (const event of sortTimelineEvents(visibleEvents)) {
        if (compareWorldDates(event.at, date) > 0) break;
        for (const change of event.changes) {
            if (change.type !== 'territory-overlay') continue;
            const targetOwnerIndex = ownerIndexById.get(change.targetCountryId);
            if (targetOwnerIndex === undefined) {
                throw new Error(`领土覆盖引用了不存在的国家：${change.targetCountryId}`);
            }
            for (const cellIndex of decodeTerritoryCellSet(change.affectedCells)) {
                ownerIndexByCell[cellIndex] = targetOwnerIndex;
            }
        }
    }

    return createTerritoryOwnershipGrid(ownerIds, ownerIndexByCell);
}

/** 精确回放到指定事件（含），用于同年多事件的定位与步进。 */
export function replayTerritoryOwnershipAtEvent(
    countries: readonly Country[],
    visibleEvents: readonly TimelineEvent[],
    eventId: string,
): TerritoryOwnershipGrid {
    const sorted = sortTimelineEvents(visibleEvents);
    const targetIndex = sorted.findIndex((event) => event.id === eventId);
    if (targetIndex < 0) throw new Error(`无法定位不存在的时间线事件：${eventId}`);
    const target = sorted[targetIndex]!;
    // 只传入到目标为止的日志，年份上限仍由统一回放入口处理。
    return replayTerritoryOwnership(countries, sorted.slice(0, targetIndex + 1), target.at);
}

export function replayTerritoryOwnershipAtCursor(
    countries: readonly Country[],
    visibleEvents: readonly TimelineEvent[],
    date: WorldDate,
    eventId: string | null,
): TerritoryOwnershipGrid {
    return eventId
        ? replayTerritoryOwnershipAtEvent(countries, visibleEvents, eventId)
        : replayTerritoryOwnership(countries, visibleEvents, date);
}

export interface TerritoryEventDelta {
    readonly eventId: string;
    readonly changedCells: Uint32Array;
}

/**
 * 从唯一事件日志重建到指定日期，并返回每个事件真正改变归属的单元。
 * 重复覆盖同一归属不会被误报为地图变化。
 */
export function replayTerritoryHistory(
    countries: readonly Country[],
    visibleEvents: readonly TimelineEvent[],
    date: WorldDate,
): {
    readonly ownership: TerritoryOwnershipGrid;
    readonly appliedEventIds: readonly string[];
    readonly deltas: readonly TerritoryEventDelta[];
} {
    const ownerIds = [UNCLAIMED_COUNTRY_ID, ...countries.map((country) => country.id)];
    const ownerIndexById = new Map(ownerIds.map((ownerId, index) => [ownerId, index]));
    if (ownerIndexById.size !== ownerIds.length) throw new TypeError('领土回放的国家 ID 必须唯一且不能包含保留无主地 ID');
    const ownerIndexByCell = new Uint32Array(TERRITORY_GRID_CELL_COUNT);
    const appliedEventIds: string[] = [];
    const deltas: TerritoryEventDelta[] = [];
    for (const event of sortTimelineEvents(visibleEvents)) {
        if (compareWorldDates(event.at, date) > 0) break;
        const changed = new Set<number>();
        for (const change of event.changes) {
            if (change.type !== 'territory-overlay') continue;
            const targetOwnerIndex = ownerIndexById.get(change.targetCountryId);
            if (targetOwnerIndex === undefined) throw new Error(`领土覆盖引用了不存在的国家：${change.targetCountryId}`);
            for (const cellIndex of decodeTerritoryCellSet(change.affectedCells)) {
                if (ownerIndexByCell[cellIndex] === targetOwnerIndex) continue;
                ownerIndexByCell[cellIndex] = targetOwnerIndex;
                changed.add(cellIndex);
            }
        }
        appliedEventIds.push(event.id);
        deltas.push(Object.freeze({ eventId: event.id, changedCells: Uint32Array.from([...changed].sort((a, b) => a - b)) }));
    }
    return Object.freeze({
        ownership: createTerritoryOwnershipGrid(ownerIds, ownerIndexByCell),
        appliedEventIds: Object.freeze(appliedEventIds),
        deltas: Object.freeze(deltas),
    });
}
