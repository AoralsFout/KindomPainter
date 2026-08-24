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
import {
    appendContentRemoval,
    type AppendContentRemovalInput,
} from '@/domain/contentRemoval';
import { ProjectCommandHistory, type ProjectSessionSnapshot } from '@/domain/commandHistory';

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
    const commandHistory = new ProjectCommandHistory();
    const canUndo = ref(false);
    const canRedo = ref(false);
    const undoLabel = ref('');
    const redoLabel = ref('');

    function syncCommandHistory(): void {
        canUndo.value = commandHistory.canUndo;
        canRedo.value = commandHistory.canRedo;
        undoLabel.value = commandHistory.undoLabel;
        redoLabel.value = commandHistory.redoLabel;
    }

    function sessionSnapshot(projectValue = project.value, branchId = activeBranchId.value): ProjectSessionSnapshot {
        return { project: projectValue, activeBranchId: branchId };
    }

    function applyCommand(nextProject: WorldProject, label: string, nextBranchId = activeBranchId.value): void {
        const before = sessionSnapshot();
        const after = sessionSnapshot(nextProject, nextBranchId);
        commandHistory.record({ label, before, after });
        project.value = nextProject;
        activeBranchId.value = nextBranchId;
        currentEventId.value = null;
        syncCommandHistory();
    }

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
        commandHistory.clear();
        project.value = nextProject;
        activeBranchId.value = nextProject.rootBranchId;
        currentDate.value = { year: 0 };
        currentEventId.value = null;
        syncCommandHistory();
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
        applyCommand(nextProject, '修改地形');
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
        applyCommand(result.project, `创建世界线“${result.branch.name}”`, result.branch.id);
        return result.branch;
    }

    function renameActiveBranch(name: string): void {
        const branch = activeBranch.value;
        if (!branch) throw new Error('当前没有可重命名的分支');
        applyCommand(renameBranch(project.value, branch.id, name), '重命名世界线');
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
        applyCommand(commit.project, `建立国家“${input.country.name}”`);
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
        applyCommand(commit.project, '修改国家资料');
        return commit.event;
    }

    function setCountryArchiveStatus(countryId: EntityId, archived: boolean): void {
        applyCommand(setCountryArchived(project.value, countryId, archived), archived ? '归档国家' : '恢复国家');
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
        applyCommand(commit.project, `提交领土事件“${commit.event.title}”`);
        return commit.event;
    }

    function commitEventRevision(
        input: Omit<AppendEventRevisionInput, 'project' | 'branchId' | 'at'>,
    ): TimelineEvent {
        const commit = appendEventRevision({ ...input, project: project.value, branchId: activeBranchId.value, at: currentDate.value });
        applyCommand(commit.project, `修订历史事件“${commit.event.title}”`);
        return commit.event;
    }

    function commitFacility(
        input: Omit<AppendFacilityInput, 'project' | 'branchId' | 'at'>,
    ): import('@/domain/model').Facility {
        if (currentEventId.value) throw new Error('请先回到该年份末再放置或编辑设施');
        const commit = appendFacility({
            ...input,
            project: project.value,
            branchId: activeBranchId.value,
            at: currentDate.value,
        });
        applyCommand(commit.project, `${commit.event.title.startsWith('编辑') ? '编辑' : '放置'}设施“${commit.facility.name}”`);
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
        applyCommand(commit.project, `绘制路径“${commit.path.name || '未命名路径'}”`);
        return commit.path;
    }

    function commitWorldAnnotation(
        input: Omit<AppendAnnotationInput, 'project' | 'branchId' | 'at'>,
    ): import('@/domain/model').WorldAnnotation {
        if (currentEventId.value) throw new Error('请先回到该年份末再创建或编辑标注');
        const commit = appendWorldAnnotation({ ...input, project: project.value, branchId: activeBranchId.value, at: currentDate.value });
        applyCommand(commit.project, `${input.annotationId ? '编辑' : '创建'}标注`);
        return commit.annotation;
    }

    function commitContentRemoval(
        input: Omit<AppendContentRemovalInput, 'project' | 'branchId' | 'at'>,
    ): TimelineEvent {
        if (currentEventId.value) throw new Error('请先回到该年份末再删除内容');
        const commit = appendContentRemoval({
            ...input,
            project: project.value,
            branchId: activeBranchId.value,
            at: currentDate.value,
        });
        applyCommand(commit.project, commit.event.title);
        return commit.event;
    }

    function restoreCommandSnapshot(snapshot: ProjectSessionSnapshot | null): boolean {
        if (!snapshot) return false;
        pauseTimeline();
        territorySnapshotCache.clear();
        project.value = snapshot.project;
        activeBranchId.value = snapshot.project.branches.some((branch) => branch.id === snapshot.activeBranchId)
            ? snapshot.activeBranchId
            : snapshot.project.rootBranchId;
        currentEventId.value = null;
        syncCommandHistory();
        return true;
    }

    function undo(): boolean { return restoreCommandSnapshot(commandHistory.undo()); }
    function redo(): boolean { return restoreCommandSnapshot(commandHistory.redo()); }

    return {
        project,
        activeBranchId,
        currentDate,
        currentEventId,
        isTimelinePlaying,
        playbackSpeed,
        canUndo,
        canRedo,
        undoLabel,
        redoLabel,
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
        commitContentRemoval,
        undo,
        redo,
    };
});
