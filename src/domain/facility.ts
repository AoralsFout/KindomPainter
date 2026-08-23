import { validateWorldProject, WorldProjectCodecError } from './codec';
import { createUniqueEntityId } from './identity';
import type {
    EntityId,
    Facility,
    FacilityKind,
    NormalizedPoint,
    TimelineEvent,
    WorldDate,
    WorldProject,
} from './model';
import { isValidWorldDate, nextTimelineEventOrder, sortTimelineEvents } from './timeline';

export const FACILITY_KIND_LABELS: Readonly<Record<FacilityKind, string>> = Object.freeze({
    city: '城市', capital: '首都', ruin: '遗迹', fortress: '要塞',
});

export interface AppendFacilityInput {
    readonly project: WorldProject;
    readonly branchId: EntityId;
    readonly at: WorldDate;
    readonly kind: FacilityKind;
    readonly name: string;
    readonly position: NormalizedPoint;
    readonly notes?: string;
    readonly facilityId?: EntityId;
    readonly eventId?: EntityId;
}

function normalizedText(value: string, field: string, maximum: number): string {
    const result = value.normalize('NFKC').trim().replace(/\s+/gu, ' ');
    if (!result) throw new TypeError(`${field}不能为空`);
    if (result.length > maximum) throw new RangeError(`${field}不能超过 ${maximum} 个字符`);
    return result;
}

function assertPoint(point: NormalizedPoint): void {
    if (![point.u, point.v].every((value) => Number.isFinite(value) && value >= 0 && value <= 1)) {
        throw new RangeError('设施位置必须位于地图归一化范围内');
    }
}

export function appendFacility(input: AppendFacilityInput): {
    readonly project: WorldProject;
    readonly event: TimelineEvent;
    readonly facility: Facility;
} {
    if (!isValidWorldDate(input.at)) throw new RangeError('设施日期必须是安全整数年份');
    const branchIndex = input.project.branches.findIndex((branch) => branch.id === input.branchId);
    if (branchIndex < 0) throw new Error(`设施分支不存在：${input.branchId}`);
    if (!(input.kind in FACILITY_KIND_LABELS)) throw new TypeError(`未知设施类型：${input.kind}`);
    assertPoint(input.position);
    const occupiedFacilityIds = input.project.branches.flatMap((branch) => branch.events)
        .flatMap((event) => event.changes)
        .flatMap((change) => change.type === 'facility-upsert' ? [change.facility.id] : []);
    const facilityId = input.facilityId ?? createUniqueEntityId('facility', occupiedFacilityIds);
    if (occupiedFacilityIds.includes(facilityId)) throw new TypeError(`设施 ID 已存在：${facilityId}`);
    const name = normalizedText(input.name, '设施名称', 80);
    const notes = input.notes?.trim();
    const facility: Facility = {
        id: facilityId,
        kind: input.kind,
        name,
        position: { ...input.position },
        ...(notes ? { notes } : {}),
    };
    const occupiedEventIds = input.project.branches.flatMap((branch) => branch.events.map((event) => event.id));
    const eventId = input.eventId ?? createUniqueEntityId('event', occupiedEventIds);
    if (occupiedEventIds.includes(eventId)) throw new TypeError(`事件 ID 已存在：${eventId}`);
    const branch = input.project.branches[branchIndex]!;
    const event: TimelineEvent = {
        id: eventId,
        at: { ...input.at },
        order: nextTimelineEventOrder(branch.events, input.at),
        title: `放置${FACILITY_KIND_LABELS[input.kind]}：${name}`,
        tags: ['设施', FACILITY_KIND_LABELS[input.kind]],
        relatedCountryIds: [],
        changes: [{ type: 'facility-upsert', facility }],
    };
    const branches = input.project.branches.map((item, index) => index === branchIndex
        ? { ...item, events: sortTimelineEvents([...item.events, event]) }
        : item);
    const project = { ...input.project, branches };
    const validation = validateWorldProject(project);
    if (!validation.valid) throw new WorldProjectCodecError('invalid-project', '设施事件产生了无效项目', validation.issues);
    return Object.freeze({ project, event, facility });
}
