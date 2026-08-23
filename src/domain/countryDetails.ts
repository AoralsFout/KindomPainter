import { validateWorldProject, WorldProjectCodecError } from './codec';
import { resolveVisibleBranchEvents } from './branchVisibility';
import { replayCountryNames } from './countryNameHistory';
import { validateNewCountryName } from './countryName';
import { createUniqueEntityId } from './identity';
import type { EntityId, TimelineEvent, WorldDate, WorldProject } from './model';
import { isValidWorldDate, nextTimelineEventOrder, sortTimelineEvents } from './timeline';

export interface UpdateCountryDetailsInput {
    readonly name: string;
    readonly notes?: string;
}

export interface CommitCountryDetailsInput extends UpdateCountryDetailsInput {
    readonly project: WorldProject;
    readonly branchId: EntityId;
    readonly at: WorldDate;
    readonly countryId: EntityId;
    readonly eventId?: EntityId;
}

export interface CountryDetailsCommit {
    readonly project: WorldProject;
    readonly event: TimelineEvent | null;
}

/** 资料与改名事件原子提交；仅改备注时不会制造空历史事件。 */
export function commitCountryDetails(input: CommitCountryDetailsInput): CountryDetailsCommit {
    if (!isValidWorldDate(input.at)) throw new RangeError('改名年份必须是安全整数');
    const countryIndex = input.project.countries.findIndex((country) => country.id === input.countryId);
    if (countryIndex < 0) throw new Error(`国家不存在：${input.countryId}`);
    const branchIndex = input.project.branches.findIndex((branch) => branch.id === input.branchId);
    if (branchIndex < 0) throw new Error(`改名分支不存在：${input.branchId}`);
    const branch = input.project.branches[branchIndex]!;
    const namesAtCursor = replayCountryNames(
        input.project.countries,
        resolveVisibleBranchEvents(input.project, input.branchId),
        input.at,
    );
    const nameResult = validateNewCountryName(
        input.name,
        input.project.countries
            .filter((country) => country.id !== input.countryId)
            .map((country) => ({ ...country, name: namesAtCursor.get(country.id)! })),
    );
    if (!nameResult.valid) throw new TypeError(nameResult.message);
    const oldName = namesAtCursor.get(input.countryId)!;
    const nameChanged = nameResult.name !== oldName;
    const notes = input.notes?.trim();
    const current = input.project.countries[countryIndex]!;

    let event: TimelineEvent | null = null;
    let nextEvents = branch.events;
    if (nameChanged) {
        const occupiedIds = input.project.branches.flatMap((item) => item.events.map((item) => item.id));
        const eventId = input.eventId ?? createUniqueEntityId('event', occupiedIds);
        if (occupiedIds.includes(eventId)) throw new TypeError(`事件 ID 已存在：${eventId}`);
        event = {
            id: eventId,
            at: { ...input.at },
            order: nextTimelineEventOrder(branch.events, input.at),
            title: `${oldName}更名为${nameResult.name}`,
            tags: ['更名'],
            relatedCountryIds: [input.countryId],
            changes: [{ type: 'country-name-set', countryId: input.countryId, name: nameResult.name }],
        };
        nextEvents = sortTimelineEvents([...branch.events, event]);
    }

    const updated = {
        ...current,
        ...(nameChanged ? { initialName: current.initialName ?? current.name } : {}),
        name: nameChanged ? nameResult.name : current.name,
        ...(notes ? { notes } : {}),
    };
    if (!notes) delete updated.notes;
    const nextProject: WorldProject = {
        ...input.project,
        countries: input.project.countries.map((country, index) => (
            index === countryIndex ? updated : country
        )),
        branches: input.project.branches.map((item, index) => index === branchIndex
            ? { ...item, events: nextEvents }
            : item),
    };
    const validation = validateWorldProject(nextProject);
    if (!validation.valid) {
        throw new WorldProjectCodecError(
            'invalid-project',
            '无法保存国家资料',
            validation.issues,
        );
    }
    return Object.freeze({ project: validation.project, event });
}
