import type { TimelineEvent, WorldDate } from './model';

export function isValidWorldDate(value: unknown): value is WorldDate {
    if (typeof value !== 'object' || value === null) return false;

    const year = (value as { year?: unknown }).year;
    return typeof year === 'number' && Number.isSafeInteger(year);
}

export function isValidEventOrder(order: unknown): order is number {
    return typeof order === 'number' && Number.isSafeInteger(order) && order >= 0;
}

export function compareWorldDates(left: WorldDate, right: WorldDate): number {
    return left.year - right.year;
}

function compareIds(left: string, right: string): number {
    if (left === right) return 0;
    return left < right ? -1 : 1;
}

/**
 * 时间线的完全确定排序：先按年份，再按同年显式顺序，最后以 ID 消除并列。
 */
export function compareTimelineEvents(left: TimelineEvent, right: TimelineEvent): number {
    return compareWorldDates(left.at, right.at)
        || left.order - right.order
        || compareIds(left.id, right.id);
}

export function sortTimelineEvents(events: readonly TimelineEvent[]): TimelineEvent[] {
    return [...events].sort(compareTimelineEvents);
}
