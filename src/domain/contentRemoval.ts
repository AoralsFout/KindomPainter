import { resolveVisibleBranchEvents } from './branchVisibility';
import { validateWorldProject, WorldProjectCodecError } from './codec';
import { replayWorldContent } from './contentReplay';
import { createUniqueEntityId } from './identity';
import type { EntityId, TimelineEvent, WorldChange, WorldDate, WorldProject } from './model';
import { PATH_KIND_LABELS } from './path';
import { isValidWorldDate, nextTimelineEventOrder, sortTimelineEvents } from './timeline';

export type RemovableWorldContentKind = 'facility' | 'path' | 'annotation';

export interface AppendContentRemovalInput {
    readonly project: WorldProject;
    readonly branchId: EntityId;
    readonly at: WorldDate;
    readonly kind: RemovableWorldContentKind;
    readonly entityId: EntityId;
    readonly eventId?: EntityId;
}

export function appendContentRemoval(input: AppendContentRemovalInput): {
    readonly project: WorldProject;
    readonly event: TimelineEvent;
} {
    if (!isValidWorldDate(input.at)) throw new RangeError('内容消失日期必须是安全整数年份');
    const branchIndex = input.project.branches.findIndex((branch) => branch.id === input.branchId);
    if (branchIndex < 0) throw new Error(`内容分支不存在：${input.branchId}`);
    const content = replayWorldContent(
        resolveVisibleBranchEvents(input.project, input.branchId),
        input.at,
    );

    let title: string;
    let tags: string[];
    let change: WorldChange;
    if (input.kind === 'facility') {
        const facility = content.facilities.find((item) => item.id === input.entityId);
        if (!facility) throw new Error('当前年份没有可删除的设施');
        title = `设施消失：${facility.name}`;
        tags = ['设施', '消失'];
        change = { type: 'facility-remove', facilityId: facility.id };
    } else if (input.kind === 'path') {
        const path = content.paths.find((item) => item.id === input.entityId);
        if (!path) throw new Error('当前年份没有可删除的路径');
        title = `路径消失：${path.name || PATH_KIND_LABELS[path.kind]}`;
        tags = ['路径', '消失'];
        change = { type: 'path-remove', pathId: path.id };
    } else {
        const annotation = content.annotations.find((item) => item.id === input.entityId);
        if (!annotation) throw new Error('当前年份没有可删除的标注');
        const label = annotation.kind === 'text' ? annotation.text : annotation.name || '未命名箭头';
        title = `标注消失：${label}`;
        tags = ['标注', '消失'];
        change = { type: 'annotation-remove', annotationId: annotation.id };
    }

    const occupiedEventIds = input.project.branches.flatMap((branch) => branch.events.map((event) => event.id));
    const eventId = input.eventId ?? createUniqueEntityId('event', occupiedEventIds);
    if (occupiedEventIds.includes(eventId)) throw new TypeError(`事件 ID 已存在：${eventId}`);
    const branch = input.project.branches[branchIndex]!;
    const event: TimelineEvent = {
        id: eventId,
        at: { ...input.at },
        order: nextTimelineEventOrder(branch.events, input.at),
        title,
        description: `从 ${input.at.year} 年起不再显示；此前历史保持不变。`,
        tags,
        relatedCountryIds: [],
        changes: [change],
    };
    const project = {
        ...input.project,
        branches: input.project.branches.map((item, index) => index === branchIndex
            ? { ...item, events: sortTimelineEvents([...item.events, event]) }
            : item),
    };
    const validation = validateWorldProject(project);
    if (!validation.valid) {
        throw new WorldProjectCodecError('invalid-project', '内容消失事件产生了无效项目', validation.issues);
    }
    return Object.freeze({ project, event });
}
