import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { validateWorldProject, WorldProjectCodecError } from '@/domain/codec';
import type { EntityId, TimelineEvent, WorldDate, WorldProject } from '@/domain/model';
import { createEmptyWorldProject, type CreateWorldProjectInput } from '@/domain/project';
import type { TerrainConfig } from '@/domain/terrain';
import { isValidWorldDate } from '@/domain/timeline';
import {
    appendCountryFoundation,
    type AppendCountryFoundationInput,
} from '@/domain/countryFoundation';
import { updateCountryDetails, type UpdateCountryDetailsInput } from '@/domain/countryDetails';
import { setCountryArchived } from '@/domain/countryArchive';
import {
    appendTerritoryOverlay,
    type AppendTerritoryOverlayInput,
} from '@/domain/territoryOverlayEvent';

export const useProjectStore = defineStore('project', () => {
    // 只有 project 会进入工程文件；分支和日期是当前编辑会话上下文。
    const project = ref<WorldProject>(createEmptyWorldProject());
    const activeBranchId = ref<EntityId>(project.value.rootBranchId);
    const currentDate = ref<WorldDate>({ year: 0 });

    const rootBranch = computed(() => (
        project.value.branches.find((branch) => branch.id === project.value.rootBranchId)
    ));

    const activeBranch = computed(() => (
        project.value.branches.find((branch) => branch.id === activeBranchId.value)
        ?? rootBranch.value
    ));

    function replaceProject(nextProject: WorldProject): void {
        const result = validateWorldProject(nextProject);
        if (!result.valid) {
            throw new WorldProjectCodecError(
                'invalid-project',
                '无法载入无效项目',
                result.issues,
            );
        }

        project.value = nextProject;
        activeBranchId.value = nextProject.rootBranchId;
        currentDate.value = { year: 0 };
    }

    function createNewProject(input: CreateWorldProjectInput = {}): void {
        replaceProject(createEmptyWorldProject(input));
    }

    function replaceTerrainConfig(terrain: TerrainConfig): void {
        const nextProject: WorldProject = { ...project.value, terrain };
        const result = validateWorldProject(nextProject);
        if (!result.valid) {
            throw new WorldProjectCodecError(
                'invalid-project',
                '无法应用无效地形配置',
                result.issues,
            );
        }
        project.value = nextProject;
    }

    function selectBranch(branchId: EntityId): void {
        const branchExists = project.value.branches.some((branch) => branch.id === branchId);
        if (!branchExists) throw new Error(`分支不存在：${branchId}`);
        activeBranchId.value = branchId;
    }

    function setCurrentDate(date: WorldDate): void {
        if (!isValidWorldDate(date)) throw new Error('年份必须是安全整数');
        currentDate.value = { ...date };
    }

    function commitCountryFoundation(
        input: Omit<AppendCountryFoundationInput, 'project' | 'branchId' | 'at'>,
    ): TimelineEvent {
        const commit = appendCountryFoundation({
            ...input,
            project: project.value,
            branchId: activeBranchId.value,
            at: currentDate.value,
        });
        project.value = commit.project;
        return commit.event;
    }

    function replaceCountryDetails(countryId: EntityId, input: UpdateCountryDetailsInput): void {
        project.value = updateCountryDetails(project.value, countryId, input);
    }

    function setCountryArchiveStatus(countryId: EntityId, archived: boolean): void {
        project.value = setCountryArchived(project.value, countryId, archived);
    }

    function commitTerritoryOverlay(
        input: Omit<AppendTerritoryOverlayInput, 'project' | 'branchId' | 'at'>,
    ): TimelineEvent {
        const commit = appendTerritoryOverlay({
            ...input,
            project: project.value,
            branchId: activeBranchId.value,
            at: currentDate.value,
        });
        project.value = commit.project;
        return commit.event;
    }

    return {
        project,
        activeBranchId,
        currentDate,
        rootBranch,
        activeBranch,
        replaceProject,
        createNewProject,
        replaceTerrainConfig,
        selectBranch,
        setCurrentDate,
        commitCountryFoundation,
        replaceCountryDetails,
        setCountryArchiveStatus,
        commitTerritoryOverlay,
    };
});
