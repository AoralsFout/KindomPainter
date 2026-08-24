import { validateWorldProject, WorldProjectCodecError } from './codec';
import { createUniqueEntityId } from './identity';
import type { EntityId, NormalizedPoint, TextAnnotationPlacement, TimelineEvent, WorldAnnotation, WorldDate, WorldProject } from './model';
import { isValidWorldDate, nextTimelineEventOrder, sortTimelineEvents } from './timeline';

export type AnnotationDraft =
    | { kind: 'arrow'; name?: string; points: readonly NormalizedPoint[]; notes?: string }
    | { kind: 'text'; text: string; position: NormalizedPoint; size?: number; placement?: TextAnnotationPlacement; notes?: string };

export const DEFAULT_TEXT_ANNOTATION_SIZE = 0.1;

export interface AppendAnnotationInput {
    readonly project: WorldProject;
    readonly branchId: EntityId;
    readonly at: WorldDate;
    readonly annotation: AnnotationDraft;
    readonly annotationId?: EntityId;
    readonly eventId?: EntityId;
}

function cleanText(value: string | undefined, field: string, required = false): string | undefined {
    const result = value?.normalize('NFKC').trim().replace(/\s+/gu, ' ');
    if (required && !result) throw new TypeError(`${field}不能为空`);
    if (result && result.length > 120) throw new RangeError(`${field}不能超过 120 个字符`);
    return result || undefined;
}

function assertPoint(point: NormalizedPoint): NormalizedPoint {
    if (![point.u, point.v].every((value) => Number.isFinite(value) && value >= 0 && value <= 1)) {
        throw new RangeError('标注位置必须位于地图归一化范围内');
    }
    return { ...point };
}

export function appendWorldAnnotation(input: AppendAnnotationInput): {
    readonly project: WorldProject;
    readonly event: TimelineEvent;
    readonly annotation: WorldAnnotation;
} {
    if (!isValidWorldDate(input.at)) throw new RangeError('标注日期必须是安全整数年份');
    const branchIndex = input.project.branches.findIndex((branch) => branch.id === input.branchId);
    if (branchIndex < 0) throw new Error(`标注分支不存在：${input.branchId}`);
    const existingIds = input.project.branches.flatMap((branch) => branch.events)
        .flatMap((event) => event.changes)
        .flatMap((change) => change.type === 'annotation-upsert' ? [change.annotation.id] : []);
    const annotationId = input.annotationId ?? createUniqueEntityId('annotation', existingIds);
    const editing = existingIds.includes(annotationId);
    if (editing && !input.annotationId) throw new TypeError(`标注 ID 已存在：${annotationId}`);
    let annotation: WorldAnnotation;
    let label: string;
    if (input.annotation.kind === 'text') {
        const text = cleanText(input.annotation.text, '文字标注', true)!;
        const size = input.annotation.size ?? DEFAULT_TEXT_ANNOTATION_SIZE;
        if (!Number.isFinite(size) || size <= 0) throw new RangeError('文字大小必须是大于 0 的有限数值');
        const placement = input.annotation.placement ?? 'floating';
        annotation = { id: annotationId, kind: 'text', text, position: assertPoint(input.annotation.position), size, placement, ...(input.annotation.notes?.trim() ? { notes: input.annotation.notes.trim() } : {}) };
        label = text;
    } else {
        const points = input.annotation.points.map(assertPoint);
        if (points.length < 2 || Math.hypot(points[0]!.u - points.at(-1)!.u, points[0]!.v - points.at(-1)!.v) < 1e-6) {
            throw new RangeError('箭头至少需要两个不同落点');
        }
        const name = cleanText(input.annotation.name, '箭头名称');
        annotation = { id: annotationId, kind: 'arrow', points, ...(name ? { name } : {}), ...(input.annotation.notes?.trim() ? { notes: input.annotation.notes.trim() } : {}) };
        label = name || '未命名箭头';
    }
    const occupiedEventIds = input.project.branches.flatMap((branch) => branch.events.map((event) => event.id));
    const eventId = input.eventId ?? createUniqueEntityId('event', occupiedEventIds);
    const branch = input.project.branches[branchIndex]!;
    const event: TimelineEvent = {
        id: eventId, at: { ...input.at }, order: nextTimelineEventOrder(branch.events, input.at),
        title: `${editing ? '编辑' : '创建'}${input.annotation.kind === 'text' ? '文字标注' : '叙事箭头'}：${label}`,
        tags: ['标注', input.annotation.kind === 'text' ? '文字' : '箭头'], relatedCountryIds: [],
        changes: [{ type: 'annotation-upsert', annotation }],
    };
    const project = { ...input.project, branches: input.project.branches.map((item, index) => index === branchIndex ? { ...item, events: sortTimelineEvents([...item.events, event]) } : item) };
    const validation = validateWorldProject(project);
    if (!validation.valid) throw new WorldProjectCodecError('invalid-project', '标注事件产生了无效项目', validation.issues);
    return Object.freeze({ project, event, annotation });
}
