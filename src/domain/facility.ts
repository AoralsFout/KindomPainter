import { validateWorldProject, WorldProjectCodecError } from './codec';
import { createUniqueEntityId } from './identity';
import type {
    EntityId,
    Facility,
    FacilityIcon,
    NormalizedPoint,
    TimelineEvent,
    WorldDate,
    WorldProject,
} from './model';
import { isValidWorldDate, nextTimelineEventOrder, sortTimelineEvents } from './timeline';
import { FACILITY_PRESETS } from './facilityAppearance';

export interface AppendFacilityInput {
    readonly project: WorldProject;
    readonly branchId: EntityId;
    readonly at: WorldDate;
    readonly name: string;
    readonly position: NormalizedPoint;
    readonly icon: FacilityIcon;
    readonly color: string;
    readonly size: number;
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
    if (!FACILITY_PRESETS.some((preset) => preset.icon === input.icon)) throw new TypeError(`未知设施图标：${input.icon}`);
    if (!/^#[0-9a-f]{6}$/iu.test(input.color)) throw new TypeError('设施颜色必须是 #RRGGBB');
    if (!Number.isFinite(input.size) || input.size < 0.5 || input.size > 3) throw new RangeError('设施大小必须在 0.5 到 3 之间');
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
        name,
        position: { ...input.position },
        icon: input.icon,
        color: input.color.toLowerCase(),
        size: input.size,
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
        title: `放置设施：${name}`,
        tags: ['设施'],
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
