import { decodeTerritoryCellSet } from '@/territory/cellSet';
import { validateWorldProject, WorldProjectCodecError } from './codec';
import { createUniqueEntityId, UNCLAIMED_COUNTRY_ID } from './identity';
import type {
    CompressedCellSet,
    EntityId,
    NormalizedPoint,
    TimelineEvent,
    WorldDate,
    WorldProject,
} from './model';
import {
    isValidWorldDate,
    nextTimelineEventOrder,
    sortTimelineEvents,
} from './timeline';
import { replayCountryNames } from './countryNameHistory';
import { resolveVisibleBranchEvents } from './branchVisibility';

export interface AppendTerritoryOverlayInput {
    readonly project: WorldProject;
    readonly branchId: EntityId;
    readonly at: WorldDate;
    readonly targetCountryId: EntityId;
    readonly sourceComponentId: string;
    readonly stroke: readonly NormalizedPoint[];
    readonly affectedCells: CompressedCellSet;
    readonly affectedCountryIds: readonly EntityId[];
    readonly title?: string;
    readonly description?: string;
    readonly tags?: readonly string[];
    readonly eventId?: EntityId;
}

export interface TerritoryOverlayCommit {
    readonly project: WorldProject;
    readonly event: TimelineEvent;
}

function normalizeOptionalText(value: string | undefined): string | undefined {
    const normalized = value?.trim();
    return normalized ? normalized : undefined;
}

export function normalizeEventTags(tags: readonly string[] | undefined): string[] {
    const result: string[] = [];
    const seen = new Set<string>();
    for (const tag of tags ?? []) {
        const normalized = tag.trim();
        if (!normalized || seen.has(normalized)) continue;
        seen.add(normalized);
        result.push(normalized);
    }
    return result;
}

function defaultOverlayTitle(project: WorldProject, branchId: EntityId, at: WorldDate, targetCountryId: EntityId): string {
    if (targetCountryId === UNCLAIMED_COUNTRY_ID) return '领土无主化';
    const country = project.countries.find((item) => item.id === targetCountryId)!;
    const name = replayCountryNames(
        project.countries,
        resolveVisibleBranchEvents(project, branchId),
        at,
    ).get(country.id) ?? country.name;
    return `${name}领土扩张`;
}

/** 原子追加一项领土覆盖事件；输入项目保持不变。 */
export function appendTerritoryOverlay(
    input: AppendTerritoryOverlayInput,
): TerritoryOverlayCommit {
    if (!isValidWorldDate(input.at)) throw new RangeError('领土事件年份必须是安全整数');
    const branchIndex = input.project.branches.findIndex((branch) => branch.id === input.branchId);
    if (branchIndex < 0) throw new Error(`领土事件分支不存在：${input.branchId}`);
    const knownCountryIds = new Set(input.project.countries.map((country) => country.id));
    if (input.targetCountryId !== UNCLAIMED_COUNTRY_ID
        && !knownCountryIds.has(input.targetCountryId)) {
        throw new Error(`领土事件目标国家不存在：${input.targetCountryId}`);
    }
    if (input.sourceComponentId.trim().length === 0) throw new TypeError('领土事件缺少来源区域');
    if (input.stroke.length < 2) throw new RangeError('领土事件必须保留有效画线');
    if (decodeTerritoryCellSet(input.affectedCells).length === 0) {
        throw new RangeError('领土事件必须包含覆盖单元');
    }
    const affectedCountryIds = [...new Set(input.affectedCountryIds)]
        .filter((countryId) => countryId !== UNCLAIMED_COUNTRY_ID);
    for (const countryId of affectedCountryIds) {
        if (!knownCountryIds.has(countryId)) throw new Error(`受影响国家不存在：${countryId}`);
    }
    const relatedCountryIds = [...new Set([
        ...(input.targetCountryId === UNCLAIMED_COUNTRY_ID ? [] : [input.targetCountryId]),
        ...affectedCountryIds,
    ])];
    const occupiedEventIds = input.project.branches.flatMap((branch) => branch.events.map((event) => event.id));
    const eventId = input.eventId ?? createUniqueEntityId('event', occupiedEventIds);
    if (occupiedEventIds.includes(eventId)) throw new TypeError(`事件 ID 已存在：${eventId}`);
    const branch = input.project.branches[branchIndex]!;
    const description = normalizeOptionalText(input.description);
    const event: TimelineEvent = {
        id: eventId,
        at: { ...input.at },
        order: nextTimelineEventOrder(branch.events, input.at),
        title: normalizeOptionalText(input.title) ?? defaultOverlayTitle(input.project, input.branchId, input.at, input.targetCountryId),
        ...(description ? { description } : {}),
        tags: normalizeEventTags(input.tags),
        relatedCountryIds,
        changes: [{
            type: 'territory-overlay',
            targetCountryId: input.targetCountryId,
            sourceComponentId: input.sourceComponentId,
            stroke: input.stroke.map((point) => ({ ...point })),
            affectedCells: {
                encoding: 'rle-v1',
                runs: input.affectedCells.runs.map((run) => ({ ...run })),
            },
        }],
    };
    const nextProject: WorldProject = {
        ...input.project,
        branches: input.project.branches.map((existing, index) => index === branchIndex
            ? { ...existing, events: sortTimelineEvents([...existing.events, event]) }
            : existing),
    };
    const validation = validateWorldProject(nextProject);
    if (!validation.valid) {
        throw new WorldProjectCodecError('invalid-project', '无法提交无效的领土事件', validation.issues);
    }
    return Object.freeze({ project: validation.project, event });
}
