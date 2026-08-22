import { computed, ref, shallowRef, watch } from 'vue';
import { defineStore } from 'pinia';
import { UNCLAIMED_COUNTRY_ID } from '@/domain/identity';
import type { EntityId, TimelineEvent, WorldProject } from '@/domain/model';
import { territoryTerrainConfigKey } from '@/territory/derivedData';
import { replayTerritoryOwnership } from '@/territory/ownershipReplay';
import type { ValidTerritoryOverlayCandidate } from './territoryPreview';
import { useProjectStore } from './project';
import { useTerritoryDerivedStore } from './territoryDerived';
import { useTerritoryPreviewStore } from './territoryPreview';
import { calculateTerritoryOverlayCandidate } from '@/territory/overlayCandidate';
import { replayCountryNames } from '@/domain/countryNameHistory';

export type TerritoryOverlayPhase = 'idle' | 'drawing' | 'preview';

interface PreviewContext {
    readonly projectSnapshot: WorldProject;
    readonly branchId: EntityId;
    readonly year: number;
    readonly terrainKey: string;
}

export const useTerritoryOverlayStore = defineStore('territory-overlay', () => {
    const projectStore = useProjectStore();
    const derivedStore = useTerritoryDerivedStore();
    const previewStore = useTerritoryPreviewStore();
    const phase = ref<TerritoryOverlayPhase>('idle');
    const targetCountryId = ref<EntityId | null>(null);
    const drawingError = ref<string | null>(null);
    const capturedPointCount = ref(0);
    const title = ref('');
    const description = ref('');
    const tagsText = ref('');
    const candidate = shallowRef<ValidTerritoryOverlayCandidate | null>(null);
    let previewContext: PreviewContext | null = null;

    const targetCountry = computed(() => projectStore.project.countries.find(
        (country) => country.id === targetCountryId.value,
    ) ?? null);
    const countryNames = computed(() => replayCountryNames(
        projectStore.project.countries,
        projectStore.activeBranch?.events ?? [],
        projectStore.currentDate,
        projectStore.currentEventId,
    ));
    const targetName = computed(() => targetCountryId.value === UNCLAIMED_COUNTRY_ID
        ? '无主之地'
        : countryNames.value.get(targetCountryId.value ?? '') ?? '未知国家');
    const targetColor = computed(() => targetCountry.value?.color ?? '#9CA3AF');
    const affectedCountries = computed(() => (candidate.value?.affectedOwners ?? [])
        .filter((owner) => owner.countryId !== UNCLAIMED_COUNTRY_ID)
        .map((owner) => ({
            country: projectStore.project.countries.find((item) => item.id === owner.countryId)!,
            displayName: countryNames.value.get(owner.countryId) ?? '未知国家',
            cellCount: owner.cellCount,
        }))
        .filter((item) => item.country));

    function beginOverlay(countryId: EntityId): void {
        if (phase.value !== 'idle') return;
        if (countryId !== UNCLAIMED_COUNTRY_ID
            && !projectStore.project.countries.some((country) => country.id === countryId)) {
            throw new Error(`领土覆盖目标不存在：${countryId}`);
        }
        targetCountryId.value = countryId;
        drawingError.value = null;
        capturedPointCount.value = 0;
        title.value = '';
        description.value = '';
        tagsText.value = '';
        candidate.value = null;
        previewContext = null;
        phase.value = 'drawing';
    }

    function beginStroke(): void {
        if (phase.value !== 'drawing') return;
        previewStore.cancelCandidatePreview();
        drawingError.value = null;
        capturedPointCount.value = 1;
    }

    function updateStrokeProgress(count: number): void {
        if (phase.value === 'drawing') capturedPointCount.value = count;
    }

    function reportDrawingError(message: string): void {
        if (phase.value !== 'drawing') return;
        drawingError.value = message;
        capturedPointCount.value = 0;
        previewStore.cancelCandidatePreview();
    }

    function showCandidatePreview(nextCandidate: ValidTerritoryOverlayCandidate, terrainKey: string): void {
        if (phase.value !== 'drawing' || !targetCountryId.value) throw new Error('当前没有领土覆盖画线');
        candidate.value = nextCandidate;
        previewStore.showCandidatePreview(nextCandidate, targetColor.value, terrainKey);
        previewContext = {
            projectSnapshot: projectStore.project,
            branchId: projectStore.activeBranchId,
            year: projectStore.currentDate.year,
            terrainKey,
        };
        phase.value = 'preview';
    }

    function retryDrawing(): void {
        if (phase.value !== 'preview') return;
        previewStore.cancelCandidatePreview();
        candidate.value = null;
        previewContext = null;
        drawingError.value = null;
        capturedPointCount.value = 0;
        phase.value = 'drawing';
    }

    function commitOverlay(): { status: 'committed'; event: TimelineEvent } | { status: 'invalid'; message: string } {
        const currentCandidate = candidate.value;
        const context = previewContext;
        const target = targetCountryId.value;
        const invalid = (message: string) => {
            drawingError.value = message;
            return { status: 'invalid' as const, message };
        };
        if (phase.value !== 'preview' || !currentCandidate || !context || !target) {
            return invalid('当前没有可确认的领土预览');
        }
        if (projectStore.project !== context.projectSnapshot
            || projectStore.activeBranchId !== context.branchId
            || projectStore.currentDate.year !== context.year) {
            return invalid('项目、世界线或年份已变化，请重新画线');
        }
        const derived = derivedStore.data;
        if (derivedStore.status !== 'ready' || !derived
            || context.terrainKey !== derived.terrainKey
            || context.terrainKey !== territoryTerrainConfigKey(projectStore.project.terrain)) {
            return invalid('地形已变化或领土数据尚未准备，请重新画线');
        }
        let refreshed;
        try {
            const ownership = replayTerritoryOwnership(
                projectStore.project.countries,
                projectStore.activeBranch?.events ?? [],
                projectStore.currentDate,
            );
            refreshed = calculateTerritoryOverlayCandidate({
                landMask: derived.landMask,
                ownership,
                targetCountryId: target,
                stroke: currentCandidate.stroke,
            });
        } catch {
            return invalid('当前领土状态无法复核，请重新画线');
        }
        if (refreshed.status !== 'valid'
            || refreshed.targetCountryId !== currentCandidate.targetCountryId
            || refreshed.sourceComponentId !== currentCandidate.sourceComponentId
            || refreshed.affectedCells.runs.length !== currentCandidate.affectedCells.runs.length
            || refreshed.affectedCells.runs.some((run, index) => {
                const previous = currentCandidate.affectedCells.runs[index];
                return !previous || run.start !== previous.start || run.length !== previous.length;
            })) {
            return invalid('当前领土已变化，预览失效，请重新画线');
        }
        let event: TimelineEvent;
        try {
            event = projectStore.commitTerritoryOverlay({
                targetCountryId: target,
                sourceComponentId: currentCandidate.sourceComponentId,
                stroke: currentCandidate.stroke,
                affectedCells: currentCandidate.affectedCells,
                affectedCountryIds: currentCandidate.affectedOwners.map((owner) => owner.countryId),
                title: title.value,
                description: description.value,
                tags: tagsText.value.split(/[,，]/),
            });
        } catch {
            return invalid('领土事件未能保存，请检查项目后重试');
        }
        cancelOverlay();
        return { status: 'committed', event };
    }

    function cancelOverlay(): void {
        previewStore.cancelCandidatePreview();
        phase.value = 'idle';
        targetCountryId.value = null;
        drawingError.value = null;
        capturedPointCount.value = 0;
        title.value = '';
        description.value = '';
        tagsText.value = '';
        candidate.value = null;
        previewContext = null;
    }

    watch(() => projectStore.project.id, cancelOverlay, { flush: 'sync' });

    return {
        phase, targetCountryId, targetCountry, targetName, targetColor, drawingError,
        capturedPointCount, title, description, tagsText, candidate, affectedCountries,
        beginOverlay, beginStroke, updateStrokeProgress, reportDrawingError,
        showCandidatePreview, retryDrawing, commitOverlay, cancelOverlay,
    };
});
