import type {
    Facility,
    TimelineEvent,
    WorldAnnotation,
    WorldDate,
    WorldPath,
} from './model';
import { compareWorldDates, sortTimelineEvents } from './timeline';

export interface WorldContentState {
    readonly facilities: readonly Facility[];
    readonly paths: readonly WorldPath[];
    readonly annotations: readonly WorldAnnotation[];
}

function eventsThroughCursor(
    visibleEvents: readonly TimelineEvent[],
    date: WorldDate,
    eventId: string | null,
): TimelineEvent[] {
    const sorted = sortTimelineEvents(visibleEvents);
    if (eventId) {
        const index = sorted.findIndex((event) => event.id === eventId);
        if (index < 0) throw new Error(`无法定位不存在的时间线事件：${eventId}`);
        return sorted.slice(0, index + 1);
    }
    return sorted.filter((event) => compareWorldDates(event.at, date) <= 0);
}

export function replayWorldContent(
    visibleEvents: readonly TimelineEvent[],
    date: WorldDate,
    eventId: string | null = null,
): WorldContentState {
    const facilities = new Map<string, Facility>();
    const paths = new Map<string, WorldPath>();
    const annotations = new Map<string, WorldAnnotation>();
    for (const event of eventsThroughCursor(visibleEvents, date, eventId)) {
        for (const change of event.changes) {
            switch (change.type) {
                case 'facility-upsert': facilities.set(change.facility.id, change.facility); break;
                case 'facility-remove': facilities.delete(change.facilityId); break;
                case 'path-upsert': paths.set(change.path.id, change.path); break;
                case 'path-remove': paths.delete(change.pathId); break;
                case 'annotation-upsert': annotations.set(change.annotation.id, change.annotation); break;
                case 'annotation-remove': annotations.delete(change.annotationId); break;
            }
        }
    }
    return Object.freeze({
        facilities: Object.freeze([...facilities.values()]),
        paths: Object.freeze([...paths.values()]),
        annotations: Object.freeze([...annotations.values()]),
    });
}
