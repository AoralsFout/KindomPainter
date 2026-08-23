import { validateWorldProject, WorldProjectCodecError } from './codec';
import { createUniqueEntityId } from './identity';
import type { EntityId, NormalizedPoint, PathKind, TimelineEvent, WorldDate, WorldPath, WorldProject } from './model';
import { isValidWorldDate, nextTimelineEventOrder, sortTimelineEvents } from './timeline';

export const PATH_KIND_LABELS: Readonly<Record<PathKind, string>> = Object.freeze({
    road: '道路',
    'trade-route': '商路',
    'sea-route': '航线',
    river: '河流',
    'border-note': '边界注记',
});

export interface AppendWorldPathInput {
    readonly project: WorldProject;
    readonly branchId: EntityId;
    readonly at: WorldDate;
    readonly kind: PathKind;
    readonly name?: string;
    readonly points: readonly NormalizedPoint[];
    readonly notes?: string;
    readonly pathId?: EntityId;
    readonly eventId?: EntityId;
}

function cleanPoints(points: readonly NormalizedPoint[]): NormalizedPoint[] {
    const clean: NormalizedPoint[] = [];
    for (const point of points) {
        if (![point.u, point.v].every((value) => Number.isFinite(value) && value >= 0 && value <= 1)) {
            throw new RangeError('路径落点必须位于地图归一化范围内');
        }
        const previous = clean.at(-1);
        if (!previous || Math.hypot(previous.u - point.u, previous.v - point.v) > 1e-6) clean.push({ ...point });
    }
    if (clean.length < 2) throw new RangeError('路径至少需要两个不同落点');
    return clean;
}

export function appendWorldPath(input: AppendWorldPathInput): {
    readonly project: WorldProject;
    readonly event: TimelineEvent;
    readonly path: WorldPath;
} {
    if (!isValidWorldDate(input.at)) throw new RangeError('路径日期必须是安全整数年份');
    if (!(input.kind in PATH_KIND_LABELS)) throw new TypeError(`未知路径类型：${input.kind}`);
    const branchIndex = input.project.branches.findIndex((branch) => branch.id === input.branchId);
    if (branchIndex < 0) throw new Error(`路径分支不存在：${input.branchId}`);
    const points = cleanPoints(input.points);
    const name = input.name?.normalize('NFKC').trim().replace(/\s+/gu, ' ');
    if (name && name.length > 80) throw new RangeError('路径名称不能超过 80 个字符');
    const occupiedPathIds = input.project.branches.flatMap((branch) => branch.events)
        .flatMap((event) => event.changes)
        .flatMap((change) => change.type === 'path-upsert' ? [change.path.id] : []);
    const pathId = input.pathId ?? createUniqueEntityId('path', occupiedPathIds);
    if (occupiedPathIds.includes(pathId)) throw new TypeError(`路径 ID 已存在：${pathId}`);
    const path: WorldPath = {
        id: pathId,
        kind: input.kind,
        points,
        ...(name ? { name } : {}),
        ...(input.notes?.trim() ? { notes: input.notes.trim() } : {}),
    };
    const occupiedEventIds = input.project.branches.flatMap((branch) => branch.events.map((event) => event.id));
    const eventId = input.eventId ?? createUniqueEntityId('event', occupiedEventIds);
    const branch = input.project.branches[branchIndex]!;
    const event: TimelineEvent = {
        id: eventId,
        at: { ...input.at },
        order: nextTimelineEventOrder(branch.events, input.at),
        title: `绘制${PATH_KIND_LABELS[input.kind]}${name ? `：${name}` : ''}`,
        tags: ['路径', PATH_KIND_LABELS[input.kind]],
        relatedCountryIds: [],
        changes: [{ type: 'path-upsert', path }],
    };
    const project = {
        ...input.project,
        branches: input.project.branches.map((item, index) => index === branchIndex
            ? { ...item, events: sortTimelineEvents([...item.events, event]) }
            : item),
    };
    const validation = validateWorldProject(project);
    if (!validation.valid) throw new WorldProjectCodecError('invalid-project', '路径事件产生了无效项目', validation.issues);
    return Object.freeze({ project, event, path });
}
