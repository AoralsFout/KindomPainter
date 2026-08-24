import { UNCLAIMED_COUNTRY_ID } from './identity';
import {
    PROJECT_VERSION,
    type WorldChange,
    type WorldProject,
} from './model';
import { compareTimelineEvents, isValidEventOrder, isValidWorldDate } from './timeline';
import { TERRITORY_GRID_CELL_COUNT } from '@/territory/gridConfig';
import { resolveVisibleBranchEvents } from './branchVisibility';
import { FACILITY_PRESETS } from './facilityAppearance';

export interface ProjectValidationIssue {
    path: string;
    message: string;
}

export type ProjectValidationResult =
    | { valid: true; project: WorldProject }
    | { valid: false; issues: ProjectValidationIssue[] };

export type ProjectCodecErrorCode =
    | 'invalid-json'
    | 'unsupported-version'
    | 'invalid-project';

export class WorldProjectCodecError extends Error {
    readonly name = 'WorldProjectCodecError';

    constructor(
        readonly code: ProjectCodecErrorCode,
        message: string,
        readonly issues: ProjectValidationIssue[] = [],
    ) {
        super(message);
    }
}

type UnknownRecord = Record<string, unknown>;

const FACILITY_KINDS = new Set(['city', 'capital', 'ruin', 'fortress']);
const FACILITY_ICONS = new Set<string>(FACILITY_PRESETS.map((preset) => preset.icon));
const PATH_KINDS = new Set(['road', 'trade-route', 'sea-route', 'river', 'border-note']);
const CHANGE_TYPES = new Set([
    'territory-overlay',
    'country-name-set',
    'facility-upsert',
    'facility-remove',
    'path-upsert',
    'path-remove',
    'annotation-upsert',
    'annotation-remove',
]);

function isRecord(value: unknown): value is UnknownRecord {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function addIssue(
    issues: ProjectValidationIssue[],
    path: string,
    message: string,
): void {
    issues.push({ path, message });
}

function validateRequiredString(
    value: unknown,
    path: string,
    issues: ProjectValidationIssue[],
): value is string {
    if (typeof value === 'string' && value.trim().length > 0) return true;
    addIssue(issues, path, '必须是非空字符串');
    return false;
}

function validateOptionalString(
    value: unknown,
    path: string,
    issues: ProjectValidationIssue[],
): void {
    if (value !== undefined && typeof value !== 'string') {
        addIssue(issues, path, '必须是字符串');
    }
}

function validateStringArray(
    value: unknown,
    path: string,
    issues: ProjectValidationIssue[],
): void {
    if (!Array.isArray(value)) {
        addIssue(issues, path, '必须是数组');
        return;
    }
    value.forEach((item, index) => {
        if (typeof item !== 'string') addIssue(issues, `${path}[${index}]`, '必须是字符串');
    });
}

function validatePoint(
    value: unknown,
    path: string,
    issues: ProjectValidationIssue[],
): void {
    if (!isRecord(value)) {
        addIssue(issues, path, '必须是归一化坐标对象');
        return;
    }
    for (const key of ['u', 'v'] as const) {
        const coordinate = value[key];
        if (typeof coordinate !== 'number' || !Number.isFinite(coordinate)
            || coordinate < 0 || coordinate > 1) {
            addIssue(issues, `${path}.${key}`, '必须是 0 到 1 之间的有限数字');
        }
    }
}

function validateFiniteNumber(
    value: unknown,
    path: string,
    issues: ProjectValidationIssue[],
    options: { min?: number; max?: number; integer?: boolean } = {},
): void {
    const validNumber = typeof value === 'number' && Number.isFinite(value);
    const validInteger = !options.integer || Number.isSafeInteger(value);
    const validMinimum = options.min === undefined || (validNumber && value >= options.min);
    const validMaximum = options.max === undefined || (validNumber && value <= options.max);
    if (!validNumber || !validInteger || !validMinimum || !validMaximum) {
        const range = options.min !== undefined || options.max !== undefined
            ? `，范围 ${options.min ?? '-∞'} 到 ${options.max ?? '+∞'}`
            : '';
        addIssue(issues, path, `必须是${options.integer ? '安全整数' : '有限数字'}${range}`);
    }
}

function validateTerrain(
    value: unknown,
    path: string,
    issues: ProjectValidationIssue[],
): void {
    if (!isRecord(value)) {
        addIssue(issues, path, '必须是地形配置对象');
        return;
    }
    validateRequiredString(value.seed, `${path}.seed`, issues);
    validateFiniteNumber(value.sampleWidth, `${path}.sampleWidth`, issues, { min: 1, integer: true });
    validateFiniteNumber(value.sampleHeight, `${path}.sampleHeight`, issues, { min: 1, integer: true });
    validateFiniteNumber(value.noiseScale, `${path}.noiseScale`, issues, { min: Number.EPSILON });
    validateFiniteNumber(value.mountainScale, `${path}.mountainScale`, issues, { min: Number.EPSILON });
    validateFiniteNumber(value.seaLevel, `${path}.seaLevel`, issues, { min: 0, max: 1 });
    validateFiniteNumber(
        value.mountainMaskRange,
        `${path}.mountainMaskRange`,
        issues,
        { min: Number.EPSILON, max: 1 },
    );

    if (!isRecord(value.land)) {
        addIssue(issues, `${path}.land`, '必须是陆地噪声配置');
    } else {
        validateFiniteNumber(value.land.octaves, `${path}.land.octaves`, issues, { min: 1, integer: true });
        validateFiniteNumber(value.land.lacunarity, `${path}.land.lacunarity`, issues, { min: Number.EPSILON });
        validateFiniteNumber(value.land.persistence, `${path}.land.persistence`, issues, { min: 0, max: 1 });
        validateFiniteNumber(value.land.rotationStep, `${path}.land.rotationStep`, issues);
    }

    if (!isRecord(value.mountains)) {
        addIssue(issues, `${path}.mountains`, '必须是山脉噪声配置');
    } else {
        validateFiniteNumber(value.mountains.octaves, `${path}.mountains.octaves`, issues, { min: 1, integer: true });
        validateFiniteNumber(value.mountains.lacunarity, `${path}.mountains.lacunarity`, issues, { min: Number.EPSILON });
        validateFiniteNumber(value.mountains.gain, `${path}.mountains.gain`, issues, { min: 0, max: 1 });
        validateFiniteNumber(value.mountains.ridgeOffset, `${path}.mountains.ridgeOffset`, issues, { min: 0, max: 2 });
    }
}

function validatePointArray(
    value: unknown,
    path: string,
    issues: ProjectValidationIssue[],
): void {
    if (!Array.isArray(value)) {
        addIssue(issues, path, '必须是坐标数组');
        return;
    }
    value.forEach((point, index) => validatePoint(point, `${path}[${index}]`, issues));
}

function validateCompressedCells(
    value: unknown,
    path: string,
    issues: ProjectValidationIssue[],
): void {
    if (!isRecord(value)) {
        addIssue(issues, path, '必须是压缩单元集');
        return;
    }
    if (value.encoding !== 'rle-v1') addIssue(issues, `${path}.encoding`, '必须是 rle-v1');
    if (!Array.isArray(value.runs)) {
        addIssue(issues, `${path}.runs`, '必须是数组');
        return;
    }
    let previousEnd = -1;
    value.runs.forEach((run, index) => {
        const runPath = `${path}.runs[${index}]`;
        if (!isRecord(run)) {
            addIssue(issues, runPath, '必须是游程对象');
            return;
        }
        const validStart = Number.isSafeInteger(run.start) && (run.start as number) >= 0;
        const validLength = Number.isSafeInteger(run.length) && (run.length as number) > 0;
        if (!validStart) {
            addIssue(issues, `${runPath}.start`, '必须是非负安全整数');
        }
        if (!validLength) {
            addIssue(issues, `${runPath}.length`, '必须是正安全整数');
        }
        if (!validStart || !validLength) return;

        const start = run.start as number;
        const length = run.length as number;
        const end = start + length;
        if (!Number.isSafeInteger(end) || end > TERRITORY_GRID_CELL_COUNT) {
            addIssue(issues, `${runPath}.length`, '游程不能越过固定领土格网');
        }
        if (previousEnd >= 0 && start <= previousEnd) {
            addIssue(
                issues,
                `${runPath}.start`,
                start === previousEnd ? '相邻游程必须合并' : '游程必须升序且不能重叠',
            );
        }
        previousEnd = Math.max(previousEnd, end);
    });
}

function validateFacility(
    value: unknown,
    path: string,
    issues: ProjectValidationIssue[],
): void {
    if (!isRecord(value)) {
        addIssue(issues, path, '必须是设施对象');
        return;
    }
    validateRequiredString(value.id, `${path}.id`, issues);
    if (value.kind !== undefined && (typeof value.kind !== 'string' || !FACILITY_KINDS.has(value.kind))) {
        addIssue(issues, `${path}.kind`, '旧版设施类型无效');
    }
    validateRequiredString(value.name, `${path}.name`, issues);
    validatePoint(value.position, `${path}.position`, issues);
    if (value.icon !== undefined && (typeof value.icon !== 'string' || !FACILITY_ICONS.has(value.icon))) {
        addIssue(issues, `${path}.icon`, '设施图标无效');
    }
    if (value.color !== undefined && (typeof value.color !== 'string' || !/^#[0-9a-f]{6}$/iu.test(value.color))) {
        addIssue(issues, `${path}.color`, '设施颜色必须是 #RRGGBB');
    }
    if (value.size !== undefined && (typeof value.size !== 'number' || !Number.isFinite(value.size) || value.size <= 0)) {
        addIssue(issues, `${path}.size`, '设施大小必须是大于 0 的有限数字');
    }
    validateOptionalString(value.notes, `${path}.notes`, issues);
}

function validatePath(
    value: unknown,
    path: string,
    issues: ProjectValidationIssue[],
): void {
    if (!isRecord(value)) {
        addIssue(issues, path, '必须是路径对象');
        return;
    }
    validateRequiredString(value.id, `${path}.id`, issues);
    if (typeof value.kind !== 'string' || !PATH_KINDS.has(value.kind)) {
        addIssue(issues, `${path}.kind`, '路径类型无效');
    }
    validateOptionalString(value.name, `${path}.name`, issues);
    validatePointArray(value.points, `${path}.points`, issues);
    validateOptionalString(value.notes, `${path}.notes`, issues);
}

function validateAnnotation(
    value: unknown,
    path: string,
    issues: ProjectValidationIssue[],
): void {
    if (!isRecord(value)) {
        addIssue(issues, path, '必须是标注对象');
        return;
    }
    validateRequiredString(value.id, `${path}.id`, issues);
    validateOptionalString(value.name, `${path}.name`, issues);
    validateOptionalString(value.notes, `${path}.notes`, issues);

    if (value.kind === 'arrow') {
        validatePointArray(value.points, `${path}.points`, issues);
    } else if (value.kind === 'text') {
        validateRequiredString(value.text, `${path}.text`, issues);
        validatePoint(value.position, `${path}.position`, issues);
        if (value.size !== undefined && (typeof value.size !== 'number' || !Number.isFinite(value.size) || value.size <= 0)) {
            addIssue(issues, `${path}.size`, '文字大小必须是大于 0 的有限数字');
        }
        if (value.placement !== undefined && value.placement !== 'floating' && value.placement !== 'ground') {
            addIssue(issues, `${path}.placement`, '文字布局无效');
        }
    } else {
        addIssue(issues, `${path}.kind`, '标注类型无效');
    }
}

function validateWorldChange(
    value: unknown,
    path: string,
    issues: ProjectValidationIssue[],
): void {
    if (!isRecord(value)) {
        addIssue(issues, path, '必须是世界变更对象');
        return;
    }
    if (typeof value.type !== 'string' || !CHANGE_TYPES.has(value.type)) {
        addIssue(issues, `${path}.type`, '世界变更类型无效');
        return;
    }

    switch (value.type as WorldChange['type']) {
        case 'territory-overlay':
            validateRequiredString(value.targetCountryId, `${path}.targetCountryId`, issues);
            validateRequiredString(value.sourceComponentId, `${path}.sourceComponentId`, issues);
            validatePointArray(value.stroke, `${path}.stroke`, issues);
            validateCompressedCells(value.affectedCells, `${path}.affectedCells`, issues);
            break;
        case 'country-name-set':
            validateRequiredString(value.countryId, `${path}.countryId`, issues);
            validateRequiredString(value.name, `${path}.name`, issues);
            break;
        case 'facility-upsert':
            validateFacility(value.facility, `${path}.facility`, issues);
            break;
        case 'facility-remove':
            validateRequiredString(value.facilityId, `${path}.facilityId`, issues);
            break;
        case 'path-upsert':
            validatePath(value.path, `${path}.path`, issues);
            break;
        case 'path-remove':
            validateRequiredString(value.pathId, `${path}.pathId`, issues);
            break;
        case 'annotation-upsert':
            validateAnnotation(value.annotation, `${path}.annotation`, issues);
            break;
        case 'annotation-remove':
            validateRequiredString(value.annotationId, `${path}.annotationId`, issues);
            break;
    }
}

function validateEvent(
    value: unknown,
    path: string,
    issues: ProjectValidationIssue[],
    knownCountryIds: Set<string>,
): string | null {
    if (!isRecord(value)) {
        addIssue(issues, path, '必须是事件对象');
        return null;
    }
    const id = validateRequiredString(value.id, `${path}.id`, issues) ? value.id : null;
    if (!isValidWorldDate(value.at)) addIssue(issues, `${path}.at`, '必须包含安全整数年份');
    if (!isValidEventOrder(value.order)) addIssue(issues, `${path}.order`, '必须是非负安全整数');
    validateRequiredString(value.title, `${path}.title`, issues);
    validateOptionalString(value.description, `${path}.description`, issues);
    validateStringArray(value.tags, `${path}.tags`, issues);
    validateStringArray(value.relatedCountryIds, `${path}.relatedCountryIds`, issues);
    if (value.revision !== undefined) {
        if (!isRecord(value.revision)) {
            addIssue(issues, `${path}.revision`, '必须是修订引用');
        } else {
            validateRequiredString(value.revision.ofEventId, `${path}.revision.ofEventId`, issues);
            validateOptionalString(value.revision.reason, `${path}.revision.reason`, issues);
        }
    }
    if (Array.isArray(value.relatedCountryIds)) {
        value.relatedCountryIds.forEach((countryId, index) => {
            if (typeof countryId === 'string' && !knownCountryIds.has(countryId)) {
                addIssue(issues, `${path}.relatedCountryIds[${index}]`, '引用了不存在的国家');
            }
        });
    }
    if (!Array.isArray(value.changes)) {
        addIssue(issues, `${path}.changes`, '必须是数组');
    } else {
        value.changes.forEach((change, index) => {
            validateWorldChange(change, `${path}.changes[${index}]`, issues);
            if (isRecord(change) && change.type === 'territory-overlay'
                && typeof change.targetCountryId === 'string'
                && change.targetCountryId !== UNCLAIMED_COUNTRY_ID
                && !knownCountryIds.has(change.targetCountryId)) {
                addIssue(issues, `${path}.changes[${index}].targetCountryId`, '引用了不存在的国家');
            }
            if (isRecord(change) && change.type === 'country-name-set'
                && typeof change.countryId === 'string'
                && !knownCountryIds.has(change.countryId)) {
                addIssue(issues, `${path}.changes[${index}].countryId`, '引用了不存在的国家');
            }
        });
    }
    return id;
}

export function validateWorldProject(value: unknown): ProjectValidationResult {
    const issues: ProjectValidationIssue[] = [];
    if (!isRecord(value)) {
        return { valid: false, issues: [{ path: '$', message: '项目必须是对象' }] };
    }

    if (value.version !== PROJECT_VERSION) {
        addIssue(issues, '$.version', `必须是 ${PROJECT_VERSION}`);
    }
    validateRequiredString(value.id, '$.id', issues);
    validateRequiredString(value.name, '$.name', issues);
    validateTerrain(value.terrain, '$.terrain', issues);

    const countryIds = new Set<string>();
    if (!Array.isArray(value.countries)) {
        addIssue(issues, '$.countries', '必须是数组');
    } else {
        value.countries.forEach((country, index) => {
            const path = `$.countries[${index}]`;
            if (!isRecord(country)) {
                addIssue(issues, path, '必须是国家对象');
                return;
            }
            if (validateRequiredString(country.id, `${path}.id`, issues)) {
                if (country.id === UNCLAIMED_COUNTRY_ID) {
                    addIssue(issues, `${path}.id`, '无主之地是保留 ID，不能出现在国家目录');
                } else if (countryIds.has(country.id)) {
                    addIssue(issues, `${path}.id`, '国家 ID 重复');
                }
                countryIds.add(country.id);
            }
            validateRequiredString(country.name, `${path}.name`, issues);
            if (country.initialName !== undefined) {
                validateRequiredString(country.initialName, `${path}.initialName`, issues);
            }
            if (typeof country.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(country.color)) {
                addIssue(issues, `${path}.color`, '必须是 #RRGGBB 颜色');
            }
            validateOptionalString(country.notes, `${path}.notes`, issues);
            if (country.archived !== undefined && country.archived !== true) {
                addIssue(issues, `${path}.archived`, '存在时必须为 true');
            }
        });
    }

    const branchIds = new Set<string>();
    const eventIds = new Set<string>();
    if (!Array.isArray(value.branches) || value.branches.length === 0) {
        addIssue(issues, '$.branches', '必须是非空数组');
    } else {
        value.branches.forEach((branch, branchIndex) => {
            const path = `$.branches[${branchIndex}]`;
            if (!isRecord(branch)) {
                addIssue(issues, path, '必须是分支对象');
                return;
            }
            if (validateRequiredString(branch.id, `${path}.id`, issues)) {
                if (branchIds.has(branch.id)) addIssue(issues, `${path}.id`, '分支 ID 重复');
                branchIds.add(branch.id);
            }
            validateRequiredString(branch.name, `${path}.name`, issues);
            if (branch.parent !== undefined) {
                if (!isRecord(branch.parent)) {
                    addIssue(issues, `${path}.parent`, '必须是父分支引用');
                } else {
                    validateRequiredString(branch.parent.branchId, `${path}.parent.branchId`, issues);
                    if (!isValidWorldDate(branch.parent.forkAt)) {
                        addIssue(issues, `${path}.parent.forkAt`, '必须包含安全整数年份');
                    }
                    validateOptionalString(
                        branch.parent.forkAfterEventId,
                        `${path}.parent.forkAfterEventId`,
                        issues,
                    );
                }
            }
            if (!Array.isArray(branch.events)) {
                addIssue(issues, `${path}.events`, '必须是数组');
            } else {
                branch.events.forEach((timelineEvent, eventIndex) => {
                    const eventId = validateEvent(
                        timelineEvent,
                        `${path}.events[${eventIndex}]`,
                        issues,
                        countryIds,
                    );
                    if (eventId) {
                        if (eventIds.has(eventId)) {
                            addIssue(issues, `${path}.events[${eventIndex}].id`, '事件 ID 重复');
                        }
                        eventIds.add(eventId);
                    }
                });
                const branchEventById = new Map(branch.events
                    .filter(isRecord)
                    .filter((event) => typeof event.id === 'string')
                    .map((event) => [event.id as string, event]));
                branch.events.forEach((timelineEvent, eventIndex) => {
                    if (!isRecord(timelineEvent) || !isRecord(timelineEvent.revision)
                        || typeof timelineEvent.revision.ofEventId !== 'string') return;
                    const original = branchEventById.get(timelineEvent.revision.ofEventId);
                    const revisionPath = `${path}.events[${eventIndex}].revision.ofEventId`;
                    if (!original) {
                        addIssue(issues, revisionPath, '必须引用同一分支中的现有事件');
                    } else if (original === timelineEvent) {
                        addIssue(issues, revisionPath, '事件不能修订自身');
                    } else if (isValidWorldDate(original.at) && isValidEventOrder(original.order)
                        && isValidWorldDate(timelineEvent.at) && isValidEventOrder(timelineEvent.order)
                        && compareTimelineEvents(original as unknown as import('./model').TimelineEvent, timelineEvent as unknown as import('./model').TimelineEvent) >= 0) {
                        addIssue(issues, revisionPath, '被修订事件必须排在修订事件之前');
                    }
                });
            }
        });
    }

    if (!validateRequiredString(value.rootBranchId, '$.rootBranchId', issues)
        || !branchIds.has(value.rootBranchId)) {
        addIssue(issues, '$.rootBranchId', '必须引用现有分支');
    }

    if (Array.isArray(value.branches)) {
        value.branches.forEach((branch, branchIndex) => {
            if (isRecord(branch) && isRecord(branch.parent)
                && typeof branch.parent.branchId === 'string'
                && !branchIds.has(branch.parent.branchId)) {
                addIssue(
                    issues,
                    `$.branches[${branchIndex}].parent.branchId`,
                    '引用了不存在的父分支',
                );
            }
        });
    }

    if (issues.length === 0 && Array.isArray(value.branches)) {
        const typedProject = value as unknown as WorldProject;
        const rootIndex = typedProject.branches.findIndex(
            (branch) => branch.id === typedProject.rootBranchId,
        );
        if (rootIndex >= 0 && typedProject.branches[rootIndex]!.parent) {
            addIssue(issues, `$.branches[${rootIndex}].parent`, '根分支不能包含父分支引用');
        }
        typedProject.branches.forEach((branch, branchIndex) => {
            if (branch.id !== typedProject.rootBranchId && !branch.parent) {
                addIssue(issues, `$.branches[${branchIndex}].parent`, '非根分支必须引用父分支');
                return;
            }
            try {
                resolveVisibleBranchEvents(typedProject, branch.id);
            } catch (error) {
                addIssue(
                    issues,
                    `$.branches[${branchIndex}].parent`,
                    error instanceof Error ? error.message : '无法解析分支历史',
                );
            }
        });
    }

    return issues.length === 0
        ? { valid: true, project: value as unknown as WorldProject }
        : { valid: false, issues };
}

export function encodeWorldProject(project: WorldProject): string {
    const result = validateWorldProject(project);
    if (!result.valid) {
        throw new WorldProjectCodecError('invalid-project', '当前项目数据无效，无法导出', result.issues);
    }
    return JSON.stringify(project, null, 2);
}

export function decodeWorldProject(json: string): WorldProject {
    let value: unknown;
    try {
        value = JSON.parse(json);
    } catch {
        throw new WorldProjectCodecError('invalid-json', '文件不是有效的 JSON');
    }

    if (isRecord(value) && typeof value.version === 'number'
        && value.version !== PROJECT_VERSION) {
        throw new WorldProjectCodecError(
            'unsupported-version',
            `不支持的项目版本：${value.version}（当前支持 ${PROJECT_VERSION}）`,
        );
    }

    const result = validateWorldProject(value);
    if (!result.valid) {
        throw new WorldProjectCodecError('invalid-project', '项目文件结构无效', result.issues);
    }
    return result.project;
}
