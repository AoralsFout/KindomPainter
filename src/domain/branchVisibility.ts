import type { EntityId, TimelineEvent, WorldBranch, WorldProject } from './model';
import { compareTimelineEvents, sortTimelineEvents } from './timeline';

interface LineageEvent {
    event: TimelineEvent;
    depth: number;
}

function branchOf(project: WorldProject, branchId: EntityId): WorldBranch {
    const branch = project.branches.find((item) => item.id === branchId);
    if (!branch) throw new Error(`分支不存在：${branchId}`);
    return branch;
}

function compareLineageEvents(left: LineageEvent, right: LineageEvent): number {
    const yearDifference = left.event.at.year - right.event.at.year;
    if (yearDifference !== 0) return yearDifference;
    const depthDifference = left.depth - right.depth;
    if (depthDifference !== 0) return depthDifference;
    return compareTimelineEvents(left.event, right.event);
}

function resolveLineageEvents(
    project: WorldProject,
    branchId: EntityId,
    resolving: Set<EntityId>,
): LineageEvent[] {
    if (resolving.has(branchId)) throw new Error(`分支父级形成循环：${branchId}`);
    resolving.add(branchId);
    const branch = branchOf(project, branchId);
    if (!branch.parent) {
        resolving.delete(branchId);
        return sortTimelineEvents(branch.events).map((event) => ({ event, depth: 0 }));
    }

    const parentEvents = resolveLineageEvents(project, branch.parent.branchId, resolving)
        .sort(compareLineageEvents);
    const depth = parentEvents.reduce((maximum, item) => Math.max(maximum, item.depth), -1) + 1;
    let inherited: LineageEvent[];
    if (branch.parent.forkAfterEventId) {
        const forkIndex = parentEvents.findIndex(
            ({ event }) => event.id === branch.parent!.forkAfterEventId,
        );
        if (forkIndex < 0) {
            throw new Error(`分叉事件在父级历史中不可见：${branch.parent.forkAfterEventId}`);
        }
        const forkEvent = parentEvents[forkIndex]!.event;
        if (forkEvent.at.year !== branch.parent.forkAt.year) {
            throw new Error('分叉事件年份与 forkAt 不一致');
        }
        inherited = parentEvents.slice(0, forkIndex + 1);
    } else {
        inherited = parentEvents.filter(
            ({ event }) => event.at.year <= branch.parent!.forkAt.year,
        );
    }
    const ownEvents = sortTimelineEvents(branch.events).map((event) => {
        if (event.at.year < branch.parent!.forkAt.year) {
            throw new Error(`分支事件早于分叉点：${event.id}`);
        }
        return { event, depth };
    });
    resolving.delete(branchId);
    return [...inherited, ...ownEvents].sort(compareLineageEvents);
}

/**
 * 解析一条世界线能看到的完整事件序列。返回值会按最终可见顺序重新编号同年 order，
 * 但不会改写项目内任何事件；这样子分支在分叉同年追加的本地事件总排在继承事件之后。
 */
export function resolveVisibleBranchEvents(
    project: WorldProject,
    branchId: EntityId,
): TimelineEvent[] {
    const lineage = resolveLineageEvents(project, branchId, new Set());
    let activeYear: number | null = null;
    let order = 0;
    return lineage.map(({ event }) => {
        if (event.at.year !== activeYear) {
            activeYear = event.at.year;
            order = 0;
        }
        return { ...event, order: order++ };
    });
}

export function countOwnAndInheritedEvents(
    project: WorldProject,
    branchId: EntityId,
): Readonly<{ own: number; inherited: number; total: number }> {
    const branch = branchOf(project, branchId);
    const total = resolveVisibleBranchEvents(project, branchId).length;
    return Object.freeze({ own: branch.events.length, inherited: total - branch.events.length, total });
}
