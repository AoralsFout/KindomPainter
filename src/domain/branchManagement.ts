import { validateWorldProject, WorldProjectCodecError } from './codec';
import { resolveVisibleBranchEvents } from './branchVisibility';
import { createUniqueEntityId } from './identity';
import type { EntityId, WorldBranch, WorldDate, WorldProject } from './model';
import { isValidWorldDate } from './timeline';

function normalizeBranchName(value: string): string {
    const name = value.normalize('NFKC').trim().replace(/\s+/gu, ' ');
    if (!name) throw new TypeError('世界线名称不能为空');
    if (name.length > 80) throw new RangeError('世界线名称不能超过 80 个字符');
    return name;
}

function assertUniqueBranchName(project: WorldProject, name: string, exceptId?: EntityId): void {
    const key = name.toLocaleLowerCase();
    if (project.branches.some((branch) => (
        branch.id !== exceptId && branch.name.normalize('NFKC').trim().toLocaleLowerCase() === key
    ))) throw new TypeError(`世界线名称已存在：${name}`);
}

function validated(project: WorldProject): WorldProject {
    const validation = validateWorldProject(project);
    if (!validation.valid) {
        throw new WorldProjectCodecError('invalid-project', '分支操作产生了无效项目', validation.issues);
    }
    return project;
}

export interface CreateBranchInput {
    readonly project: WorldProject;
    readonly sourceBranchId: EntityId;
    readonly forkAt: WorldDate;
    readonly forkAfterEventId?: EntityId;
    readonly name: string;
    readonly branchId?: EntityId;
}

export interface CreateBranchResult {
    readonly project: WorldProject;
    readonly branch: WorldBranch;
}

export function createBranch(input: CreateBranchInput): CreateBranchResult {
    if (!isValidWorldDate(input.forkAt)) throw new RangeError('分叉年份必须是安全整数');
    const source = input.project.branches.find((branch) => branch.id === input.sourceBranchId);
    if (!source) throw new Error(`源分支不存在：${input.sourceBranchId}`);
    const name = normalizeBranchName(input.name);
    assertUniqueBranchName(input.project, name);
    if (input.forkAfterEventId) {
        const forkEvent = resolveVisibleBranchEvents(input.project, source.id)
            .find((event) => event.id === input.forkAfterEventId);
        if (!forkEvent) throw new Error(`分叉事件在源分支中不可见：${input.forkAfterEventId}`);
        if (forkEvent.at.year !== input.forkAt.year) throw new Error('分叉事件与分叉年份不一致');
    }
    const occupiedIds = input.project.branches.map((branch) => branch.id);
    const branchId = input.branchId ?? createUniqueEntityId('branch', occupiedIds);
    if (occupiedIds.includes(branchId)) throw new TypeError(`分支 ID 已存在：${branchId}`);
    const branch: WorldBranch = {
        id: branchId,
        name,
        parent: {
            branchId: source.id,
            forkAt: { ...input.forkAt },
            ...(input.forkAfterEventId ? { forkAfterEventId: input.forkAfterEventId } : {}),
        },
        events: [],
    };
    return {
        project: validated({ ...input.project, branches: [...input.project.branches, branch] }),
        branch,
    };
}

export function renameBranch(
    project: WorldProject,
    branchId: EntityId,
    requestedName: string,
): WorldProject {
    const branchIndex = project.branches.findIndex((branch) => branch.id === branchId);
    if (branchIndex < 0) throw new Error(`分支不存在：${branchId}`);
    const name = normalizeBranchName(requestedName);
    assertUniqueBranchName(project, name, branchId);
    if (project.branches[branchIndex]!.name === name) return project;
    const branches = project.branches.map((branch, index) => (
        index === branchIndex ? { ...branch, name } : branch
    ));
    return validated({ ...project, branches });
}
