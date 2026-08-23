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
import { commitCountryDetails, type UpdateCountryDetailsInput } from '@/domain/countryDetails';
import { setCountryArchived } from '@/domain/countryArchive';
import {
    appendTerritoryOverlay,
    type AppendTerritoryOverlayInput,
} from '@/domain/territoryOverlayEvent';
import { appendEventRevision, type AppendEventRevisionInput } from '@/domain/eventRevision';
import { resolveVisibleBranchEvents } from '@/domain/branchVisibility';
import { createBranch, renameBranch } from '@/domain/branchManagement';
import { TerritorySnapshotCache } from '@/territory/snapshotCache';
import { appendFacility, type AppendFacilityInput } from '@/domain/facility';
import { appendWorldPath, type AppendWorldPathInput } from '@/domain/path';
import { appendWorldAnnotation, type AppendAnnotationInput } from '@/domain/annotation';

export const useProjectStore = defineStore('project', () => {
    // 只有 project 会进入工程文件；分支和日期是当前编辑会话上下文。
    const project = ref<WorldProject>(createEmptyWorldProject());
    const activeBranchId = ref<EntityId>(project.value.rootBranchId);
    const currentDate = ref<WorldDate>({ year: 0 });
    /** null 表示当前年份末；非空表示精确停在同年某事件之后。 */
    const currentEventId = ref<EntityId | null>(null);
    const isTimelinePlaying = ref(false);
    const playbackSpeed = ref<0.5 | 1 | 2 | 4>(1);
    let playbackTimer: ReturnType<typeof setInterval> | null = null;
    const territorySnapshotCache = new TerritorySnapshotCache();

    const rootBranch = computed(() => (
        project.value.branches.find((branch) => branch.id === project.value.rootBranchId)
    ));

    const activeBranch = computed(() => (
        project.value.branches.find((branch) => branch.id === activeBranchId.value)
        ?? rootBranch.value
    ));
    const visibleEvents = computed(() => (
        activeBranch.value
            ? resolveVisibleBranchEvents(project.value, activeBranch.value.id)
            : []
    ));

    function replaceProject(nextProject: WorldProject): void {
        pauseTimeline();
        const result = validateWorldProject(nextProject);
        if (!result.valid) {
            throw new WorldProjectCodecError(
                'invalid-project',
                '无法载入无效项目',
                result.issues,
            );
        }

        territorySnapshotCache.clear();
        project.value = nextProject;
        activeBranchId.value = nextProject.rootBranchId;
        currentDate.value = { year: 0 };
        currentEventId.value = null;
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
        pauseTimeline();
        activeBranchId.value = branchId;
        currentEventId.value = null;
    }

    function createBranchFromCursor(name: string, branchId?: EntityId): import('@/domain/model').WorldBranch {
        const source = activeBranch.value;
        if (!source) throw new Error('当前没有可用的源分支');
        const result = createBranch({
            project: project.value,
            sourceBranchId: source.id,
            forkAt: currentDate.value,
            ...(currentEventId.value ? { forkAfterEventId: currentEventId.value } : {}),
            name,
            ...(branchId ? { branchId } : {}),
        });
        project.value = result.project;
        activeBranchId.value = result.branch.id;
        return result.branch;
    }

    function renameActiveBranch(name: string): void {
        const branch = activeBranch.value;
        if (!branch) throw new Error('当前没有可重命名的分支');
        project.value = renameBranch(project.value, branch.id, name);
    }

    function setCurrentDate(date: WorldDate): void {
        if (!isValidWorldDate(date)) throw new Error('年份必须是安全整数');
        currentDate.value = { ...date };
        currentEventId.value = null;
    }

    function jumpToEvent(eventId: EntityId): void {
        const event = visibleEvents.value.find((item) => item.id === eventId);
        if (!event) throw new Error(`当前世界线不存在事件：${eventId}`);
        currentDate.value = { ...event.at };
        currentEventId.value = event.id;
    }

    function stepTimeline(direction: -1 | 1): TimelineEvent | null {
        const events = visibleEvents.value;
        if (events.length === 0) return null;
        let targetIndex: number;
        if (currentEventId.value) {
            const currentIndex = events.findIndex((event) => event.id === currentEventId.value);
            if (currentIndex < 0) throw new Error(`当前事件游标已失效：${currentEventId.value}`);
            targetIndex = currentIndex + direction;
        } else if (direction < 0) {
            targetIndex = -1;
            for (let index = events.length - 1; index >= 0; index--) {
                if (events[index]!.at.year <= currentDate.value.year) {
                    targetIndex = index;
                    break;
                }
            }
        } else {
            targetIndex = events.findIndex((event) => event.at.year > currentDate.value.year);
        }
        if (targetIndex < 0 || targetIndex >= events.length) return null;
        const target = events[targetIndex]!;
        jumpToEvent(target.id);
        return target;
    }

    function clearPlaybackTimer(): void {
        if (playbackTimer !== null) clearInterval(playbackTimer);
        playbackTimer = null;
    }

    function pauseTimeline(): void {
        clearPlaybackTimer();
        isTimelinePlaying.value = false;
    }

    function schedulePlayback(): void {
        clearPlaybackTimer();
        playbackTimer = setInterval(() => {
            if (stepTimeline(1)) return;
            const finalEvent = visibleEvents.value.at(-1);
            if (finalEvent && currentEventId.value === finalEvent.id) {
                // 最后事件已完整展示一个播放间隔；落到该年末，方便直接继续创作。
                setCurrentDate(finalEvent.at);
            }
            pauseTimeline();
        }, 1000 / playbackSpeed.value);
    }

    function playTimeline(): boolean {
        if (isTimelinePlaying.value) return true;
        const events = visibleEvents.value;
        if (events.length === 0) return false;
        const hasNext = currentEventId.value
            ? events.findIndex((event) => event.id === currentEventId.value) < events.length - 1
            : events.some((event) => event.at.year > currentDate.value.year);
        if (!hasNext) return false;
        isTimelinePlaying.value = true;
        schedulePlayback();
        return true;
    }

    function setPlaybackSpeed(speed: 0.5 | 1 | 2 | 4): void {
        if (![0.5, 1, 2, 4].includes(speed)) throw new RangeError('播放速度只支持 0.5、1、2 或 4 倍');
        playbackSpeed.value = speed;
        if (isTimelinePlaying.value) schedulePlayback();
    }

    function replayTerritoryAtCursor(
        date: WorldDate = currentDate.value,
        eventId: EntityId | null = currentEventId.value,
    ): import('@/territory/ownershipGrid').TerritoryOwnershipGrid {
        const branch = activeBranch.value;
        if (!branch) throw new Error('当前没有可回放的分支');
        return territorySnapshotCache.replay(
            `${project.value.id}/${branch.id}`,
            project.value.countries,
            visibleEvents.value,
            date,
            eventId,
        );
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

    function replaceCountryDetails(countryId: EntityId, input: UpdateCountryDetailsInput): TimelineEvent | null {
        if (currentEventId.value) throw new Error('请先回到该年份末再修改国家资料');
        const commit = commitCountryDetails({
            ...input,
            project: project.value,
            branchId: activeBranchId.value,
            at: currentDate.value,
            countryId,
        });
        project.value = commit.project;
        return commit.event;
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

    function commitEventRevision(
        input: Omit<AppendEventRevisionInput, 'project' | 'branchId' | 'at'>,
    ): TimelineEvent {
        const commit = appendEventRevision({ ...input, project: project.value, branchId: activeBranchId.value, at: currentDate.value });
        project.value = commit.project;
        return commit.event;
    }

    function commitFacility(
        input: Omit<AppendFacilityInput, 'project' | 'branchId' | 'at'>,
    ): import('@/domain/model').Facility {
        if (currentEventId.value) throw new Error('请先回到该年份末再放置设施');
        const commit = appendFacility({
            ...input,
            project: project.value,
            branchId: activeBranchId.value,
            at: currentDate.value,
        });
        project.value = commit.project;
        return commit.facility;
    }

    function commitWorldPath(
        input: Omit<AppendWorldPathInput, 'project' | 'branchId' | 'at'>,
    ): import('@/domain/model').WorldPath {
        if (currentEventId.value) throw new Error('请先回到该年份末再绘制路径');
        const commit = appendWorldPath({
            ...input,
            project: project.value,
            branchId: activeBranchId.value,
            at: currentDate.value,
        });
        project.value = commit.project;
        return commit.path;
    }

    function commitWorldAnnotation(
        input: Omit<AppendAnnotationInput, 'project' | 'branchId' | 'at'>,
    ): import('@/domain/model').WorldAnnotation {
        if (currentEventId.value) throw new Error('请先回到该年份末再创建或编辑标注');
        const commit = appendWorldAnnotation({ ...input, project: project.value, branchId: activeBranchId.value, at: currentDate.value });
        project.value = commit.project;
        return commit.annotation;
    }

    return {
        project,
        activeBranchId,
        currentDate,
        currentEventId,
        isTimelinePlaying,
        playbackSpeed,
        rootBranch,
        activeBranch,
        visibleEvents,
        replaceProject,
        createNewProject,
        replaceTerrainConfig,
        selectBranch,
        createBranchFromCursor,
        renameActiveBranch,
        setCurrentDate,
        jumpToEvent,
        stepTimeline,
        playTimeline,
        pauseTimeline,
        setPlaybackSpeed,
        replayTerritoryAtCursor,
        commitCountryFoundation,
        replaceCountryDetails,
        setCountryArchiveStatus,
        commitTerritoryOverlay,
        commitEventRevision,
        commitFacility,
        commitWorldPath,
        commitWorldAnnotation,
    };
});
