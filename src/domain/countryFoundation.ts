import { validateWorldProject, WorldProjectCodecError } from './codec';
import { validateNewCountryName } from './countryName';
import { createUniqueEntityId, UNCLAIMED_COUNTRY_ID } from './identity';
import type {
    CompressedCellSet,
    Country,
    EntityId,
    NormalizedPoint,
    TimelineEvent,
    WorldDate,
    WorldProject,
} from './model';
import { isValidWorldDate, sortTimelineEvents } from './timeline';
import { decodeTerritoryCellSet } from '@/territory/cellSet';

export interface AppendCountryFoundationInput {
    readonly project: WorldProject;
    readonly branchId: EntityId;
    readonly at: WorldDate;
    readonly country: Readonly<Country>;
    readonly sourceComponentId: string;
    readonly stroke: readonly NormalizedPoint[];
    readonly affectedCells: CompressedCellSet;
    readonly eventId?: EntityId;
}

export interface CountryFoundationCommit {
    readonly project: WorldProject;
    readonly event: TimelineEvent;
}

function nextEventOrder(events: readonly TimelineEvent[], at: WorldDate): number {
    let maximum = -1;
    for (const event of events) {
        if (event.at.year === at.year) maximum = Math.max(maximum, event.order);
    }
    if (maximum === Number.MAX_SAFE_INTEGER) {
        throw new RangeError(`年份 ${at.year} 的事件顺序已耗尽`);
    }
    return maximum + 1;
}

/** 构造已验证的新项目，不原地修改输入；调用方只需在成功后一次替换。 */
export function appendCountryFoundation(
    input: AppendCountryFoundationInput,
): CountryFoundationCommit {
    if (!isValidWorldDate(input.at)) throw new RangeError('建国年份必须是安全整数');
    if (input.country.id === UNCLAIMED_COUNTRY_ID) throw new TypeError('不能创建无主之地国家实体');
    if (input.project.countries.some((country) => country.id === input.country.id)) {
        throw new TypeError(`国家 ID 已存在：${input.country.id}`);
    }
    const nameValidation = validateNewCountryName(input.country.name, input.project.countries);
    if (!nameValidation.valid || nameValidation.name !== input.country.name) {
        throw new TypeError(nameValidation.valid
            ? '国家名称必须先完成规范化'
            : nameValidation.message);
    }
    const branchIndex = input.project.branches.findIndex((branch) => branch.id === input.branchId);
    if (branchIndex < 0) throw new Error(`建国分支不存在：${input.branchId}`);
    if (input.sourceComponentId.trim().length === 0) throw new TypeError('建国事件缺少来源区域');
    if (input.stroke.length < 3) throw new RangeError('建国事件必须保留有效画线');
    if (decodeTerritoryCellSet(input.affectedCells).length === 0) {
        throw new RangeError('建国事件必须包含领土单元');
    }

    const occupiedEventIds = input.project.branches.flatMap((branch) => (
        branch.events.map((event) => event.id)
    ));
    const eventId = input.eventId ?? createUniqueEntityId('event', occupiedEventIds);
    if (occupiedEventIds.includes(eventId)) throw new TypeError(`事件 ID 已存在：${eventId}`);
    const branch = input.project.branches[branchIndex]!;
    const event: TimelineEvent = {
        id: eventId,
        at: { ...input.at },
        order: nextEventOrder(branch.events, input.at),
        title: `${input.country.name}建立`,
        tags: ['建国'],
        relatedCountryIds: [input.country.id],
        changes: [{
            type: 'territory-overlay',
            targetCountryId: input.country.id,
            sourceComponentId: input.sourceComponentId,
            stroke: input.stroke.map((point) => ({ ...point })),
            affectedCells: {
                encoding: 'rle-v1',
                runs: input.affectedCells.runs.map((run) => ({ ...run })),
            },
        }],
    };
    const nextBranches = input.project.branches.map((existingBranch, index) => (
        index === branchIndex
            ? { ...existingBranch, events: sortTimelineEvents([...existingBranch.events, event]) }
            : existingBranch
    ));
    const nextProject: WorldProject = {
        ...input.project,
        countries: [...input.project.countries, { ...input.country }],
        branches: nextBranches,
    };
    const validation = validateWorldProject(nextProject);
    if (!validation.valid) {
        throw new WorldProjectCodecError(
            'invalid-project',
            '无法提交无效的建国事件',
            validation.issues,
        );
    }
    return Object.freeze({ project: validation.project, event });
}
