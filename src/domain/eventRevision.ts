import { validateWorldProject, WorldProjectCodecError } from './codec';
import { resolveVisibleBranchEvents } from './branchVisibility';
import { createUniqueEntityId } from './identity';
import type { EntityId, TimelineEvent, WorldChange, WorldDate, WorldProject } from './model';
import { compareWorldDates, isValidWorldDate, nextTimelineEventOrder, sortTimelineEvents } from './timeline';

export interface AppendEventRevisionInput {
    readonly project: WorldProject;
    readonly branchId: EntityId;
    readonly at: WorldDate;
    readonly originalEventId: EntityId;
    readonly title?: string;
    readonly description?: string;
    readonly reason?: string;
    readonly tags?: readonly string[];
    readonly relatedCountryIds?: readonly EntityId[];
    readonly changes?: readonly WorldChange[];
    readonly eventId?: EntityId;
}

function optionalText(value: string | undefined): string | undefined {
    const normalized = value?.trim();
    return normalized || undefined;
}

function cloneChange(change: WorldChange): WorldChange {
    return JSON.parse(JSON.stringify(change)) as WorldChange;
}

/** 追加不可变历史修订；原事件对象与输入项目均不会被改写。 */
export function appendEventRevision(input: AppendEventRevisionInput): {
    readonly project: WorldProject;
    readonly event: TimelineEvent;
} {
    if (!isValidWorldDate(input.at)) throw new RangeError('修订年份必须是安全整数');
    const branchIndex = input.project.branches.findIndex((branch) => branch.id === input.branchId);
    if (branchIndex < 0) throw new Error(`修订分支不存在：${input.branchId}`);
    const branch = input.project.branches[branchIndex]!;
    const original = resolveVisibleBranchEvents(input.project, input.branchId)
        .find((event) => event.id === input.originalEventId);
    if (!original) throw new Error(`被修订事件不存在或在当前分支不可见：${input.originalEventId}`);
    if (compareWorldDates(input.at, original.at) < 0) throw new RangeError('修订事件不能早于被修订事件');
    const occupiedIds = input.project.branches.flatMap((item) => item.events.map((event) => event.id));
    const eventId = input.eventId ?? createUniqueEntityId('event', occupiedIds);
    if (occupiedIds.includes(eventId)) throw new TypeError(`事件 ID 已存在：${eventId}`);
    const knownCountryIds = new Set(input.project.countries.map((country) => country.id));
    const relatedCountryIds = [...new Set(input.relatedCountryIds ?? original.relatedCountryIds)];
    if (relatedCountryIds.some((id) => !knownCountryIds.has(id))) throw new Error('修订事件关联了不存在的国家');
    const description = optionalText(input.description);
    const reason = optionalText(input.reason);
    const tags = [...new Set(['修订', ...(input.tags ?? []).map((tag) => tag.trim()).filter(Boolean)])];
    const event: TimelineEvent = {
        id: eventId,
        at: { ...input.at },
        order: nextTimelineEventOrder(branch.events, input.at),
        title: optionalText(input.title) ?? `修订：${original.title}`,
        ...(description ? { description } : {}),
        tags,
        relatedCountryIds,
        changes: (input.changes ?? []).map(cloneChange),
        revision: { ofEventId: original.id, ...(reason ? { reason } : {}) },
    };
    const nextProject: WorldProject = {
        ...input.project,
        branches: input.project.branches.map((item, index) => index === branchIndex
            ? { ...item, events: sortTimelineEvents([...item.events, event]) }
            : item),
    };
    const validation = validateWorldProject(nextProject);
    if (!validation.valid) throw new WorldProjectCodecError('invalid-project', '无法提交无效的历史修订', validation.issues);
    return Object.freeze({ project: validation.project, event });
}
