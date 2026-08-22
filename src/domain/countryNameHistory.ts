import type { Country, EntityId, TimelineEvent, WorldDate } from './model';
import { sortTimelineEvents } from './timeline';

/** 回放到年份末，或精确回放到同年某事件（含）后的国家名称。 */
export function replayCountryNames(
    countries: readonly Country[],
    events: readonly TimelineEvent[],
    at: WorldDate,
    afterEventId: EntityId | null = null,
): ReadonlyMap<EntityId, string> {
    const names = new Map(countries.map((country) => [
        country.id,
        country.initialName ?? country.name,
    ]));
    let cursorFound = afterEventId === null;
    for (const event of sortTimelineEvents(events)) {
        if (event.at.year > at.year) break;
        if (afterEventId !== null && event.at.year === at.year && cursorFound) break;
        for (const change of event.changes) {
            if (change.type === 'country-name-set' && names.has(change.countryId)) {
                names.set(change.countryId, change.name);
            }
        }
        if (event.id === afterEventId) cursorFound = true;
    }
    if (!cursorFound) throw new Error(`名称历史游标不存在：${afterEventId}`);
    return names;
}

export function countryNameAtCursor(
    country: Country,
    events: readonly TimelineEvent[],
    at: WorldDate,
    afterEventId: EntityId | null = null,
): string {
    return replayCountryNames([country], events, at, afterEventId).get(country.id)!;
}
