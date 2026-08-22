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

export function nextTimelineEventOrder(
    events: readonly TimelineEvent[],
    at: WorldDate,
): number {
    let maximum = -1;
    for (const event of events) {
        if (event.at.year === at.year) maximum = Math.max(maximum, event.order);
    }
    if (maximum === Number.MAX_SAFE_INTEGER) {
        throw new RangeError(`年份 ${at.year} 的事件顺序已耗尽`);
    }
    return maximum + 1;
}

/** 为整数年份滑杆保留可继续创作的前后窗口，而不把世界年代硬编码为固定区间。 */
export function timelineEditingBounds(
    events: readonly TimelineEvent[],
    current: WorldDate,
    windowYears = 100,
): { readonly minimumYear: number; readonly maximumYear: number } {
    if (!Number.isSafeInteger(windowYears) || windowYears <= 0) throw new RangeError('时间线编辑窗口必须是正安全整数');
    const years = events.map((event) => event.at.year);
    const earliest = years.length ? Math.min(...years) : 0;
    const latest = years.length ? Math.max(...years) : 0;
    return Object.freeze({
        minimumYear: Math.min(0, current.year, earliest - windowYears),
        maximumYear: Math.max(windowYears, current.year, latest + windowYears),
    });
}
