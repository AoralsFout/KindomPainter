import { computed, ref, shallowRef, watch } from 'vue';
import { defineStore } from 'pinia';
import { validateNewCountryName } from '@/domain/countryName';
import { assignCountryColor, createUniqueEntityId } from '@/domain/identity';
import type { Country, TimelineEvent, WorldProject } from '@/domain/model';
import type { ValidNewCountryCandidate } from './territoryPreview';
import { useProjectStore } from './project';
import { useTerritoryPreviewStore } from './territoryPreview';
import { territoryTerrainConfigKey } from '@/territory/derivedData';
import { decodeTerritoryCellSet } from '@/territory/cellSet';
import { TERRITORY_GRID_CELL_COUNT } from '@/territory/gridConfig';
import { replayTerritoryOwnership } from '@/territory/ownershipReplay';
import { UNCLAIMED_OWNER_INDEX } from '@/territory/ownershipGrid';

export type CountryCreationPhase = 'idle' | 'naming' | 'drawing' | 'preview';

export type ConfirmCountryNameResult =
    | { readonly status: 'ready'; readonly country: Readonly<Country> }
    | { readonly status: 'invalid'; readonly message: string };

export type CommitCountryFoundationResult =
    | {
        readonly status: 'committed';
        readonly country: Readonly<Country>;
        readonly event: Readonly<TimelineEvent>;
    }
    | { readonly status: 'invalid'; readonly message: string };

interface PreviewCommitContext {
    readonly projectSnapshot: WorldProject;
    readonly branchId: string;
    readonly year: number;
}

function hasBit(bits: Uint8Array, cellIndex: number): boolean {
    return (bits[cellIndex >>> 3]! & (1 << (cellIndex & 7))) !== 0;
}

function countSetBits(bits: Uint8Array): number {
    let count = 0;
    for (const byte of bits) {
        let remaining = byte;
        while (remaining !== 0) {
            remaining &= remaining - 1;
            count++;
        }
    }
    return count;
}

function candidateConsistencyIssue(candidate: ValidNewCountryCandidate): string | null {
    if (!Number.isSafeInteger(candidate.landCellCount) || candidate.landCellCount <= 0
        || !Number.isSafeInteger(candidate.waterCellCount) || candidate.waterCellCount < 0
        || candidate.landCellCount + candidate.waterCellCount !== candidate.cells.length) {
        return '领土预览的水陆统计已失效，请重新圈选';
    }
    if (candidate.previewBits.length !== Math.ceil(TERRITORY_GRID_CELL_COUNT / 8)
        || countSetBits(candidate.previewBits) !== candidate.cells.length) {
        return '领土预览位图已失效，请重新圈选';
    }
    let decoded: Uint32Array;
    try {
        decoded = decodeTerritoryCellSet(candidate.affectedCells);
    } catch {
        return '领土预览单元集已损坏，请重新圈选';
    }
    if (decoded.length !== candidate.cells.length) {
        return '领土预览单元集不一致，请重新圈选';
    }
    for (let index = 0; index < candidate.cells.length; index++) {
        const cellIndex = candidate.cells[index]!;
        if (cellIndex >= TERRITORY_GRID_CELL_COUNT
            || (index > 0 && cellIndex <= candidate.cells[index - 1]!)
            || decoded[index] !== cellIndex
            || !hasBit(candidate.previewBits, cellIndex)) {
            return '领土预览单元集不一致，请重新圈选';
        }
    }
    return null;
}

/** 新国家在领土确认前始终只是编辑会话草稿，不写入 WorldProject。 */
export const useCountryCreationStore = defineStore('country-creation', () => {
    const projectStore = useProjectStore();
    const territoryPreviewStore = useTerritoryPreviewStore();
    const phase = ref<CountryCreationPhase>('idle');
    const draftName = ref('');
    const targetColor = ref('');
    const validationMessage = ref<string | null>(null);
    const pendingCountry = shallowRef<Readonly<Country> | null>(null);
    const drawingError = ref<string | null>(null);
    const capturedPointCount = ref(0);
    const isActive = computed(() => phase.value !== 'idle');
    let previewCommitContext: PreviewCommitContext | null = null;

    function beginNaming(): void {
        if (phase.value !== 'idle') return;
        draftName.value = '';
        targetColor.value = assignCountryColor(
            projectStore.project.countries.map((country) => country.color),
        );
        validationMessage.value = null;
        pendingCountry.value = null;
        drawingError.value = null;
        capturedPointCount.value = 0;
        previewCommitContext = null;
        phase.value = 'naming';
    }

    function updateDraftName(name: string): void {
        draftName.value = name;
        validationMessage.value = null;
    }

    function confirmName(): ConfirmCountryNameResult {
        if (phase.value !== 'naming') {
            throw new Error('当前不在新国家命名阶段');
        }
        const result = validateNewCountryName(
            draftName.value,
            projectStore.project.countries,
        );
        if (!result.valid) {
            validationMessage.value = result.message;
            return Object.freeze({ status: 'invalid', message: result.message });
        }
        const country = Object.freeze<Country>({
            id: createUniqueEntityId(
                'country',
                projectStore.project.countries.map((existing) => existing.id),
            ),
            name: result.name,
            color: targetColor.value,
        });
        draftName.value = result.name;
        validationMessage.value = null;
        pendingCountry.value = country;
        drawingError.value = null;
        capturedPointCount.value = 0;
        phase.value = 'drawing';
        return Object.freeze({ status: 'ready', country });
    }

    function beginStroke(): void {
        if (phase.value !== 'drawing' || !pendingCountry.value) return;
        territoryPreviewStore.cancelCandidatePreview();
        drawingError.value = null;
        capturedPointCount.value = 1;
    }

    function updateStrokeProgress(pointCount: number): void {
        if (phase.value !== 'drawing') return;
        capturedPointCount.value = pointCount;
    }

    function reportDrawingError(message: string): void {
        if (phase.value !== 'drawing') return;
        territoryPreviewStore.cancelCandidatePreview();
        drawingError.value = message;
        capturedPointCount.value = 0;
    }

    function showCandidatePreview(
        candidate: ValidNewCountryCandidate,
        sourceTerrainKey: string,
    ): void {
        const country = pendingCountry.value;
        if (phase.value !== 'drawing' || !country) {
            throw new Error('当前没有可预览的新国家画线');
        }
        territoryPreviewStore.showCandidatePreview(candidate, country.color, sourceTerrainKey);
        previewCommitContext = {
            projectSnapshot: projectStore.project,
            branchId: projectStore.activeBranchId,
            year: projectStore.currentDate.year,
        };
        drawingError.value = null;
        capturedPointCount.value = candidate.stroke.length;
        phase.value = 'preview';
    }

    function retryDrawing(): void {
        if (phase.value !== 'preview') return;
        territoryPreviewStore.cancelCandidatePreview();
        drawingError.value = null;
        capturedPointCount.value = 0;
        previewCommitContext = null;
        phase.value = 'drawing';
    }

    function commitFoundation(): CommitCountryFoundationResult {
        const country = pendingCountry.value;
        const preview = territoryPreviewStore.activePreview;
        const context = previewCommitContext;
        const invalid = (message: string): CommitCountryFoundationResult => {
            drawingError.value = message;
            return Object.freeze({ status: 'invalid', message });
        };
        if (phase.value !== 'preview' || !country || !preview || !context) {
            return invalid('当前没有可确认的建国预览');
        }
        if (projectStore.project !== context.projectSnapshot
            || projectStore.activeBranchId !== context.branchId
            || projectStore.currentDate.year !== context.year) {
            return invalid('项目、世界线或年份已变化，请重新圈选');
        }
        if (preview.sourceTerrainKey !== territoryTerrainConfigKey(projectStore.project.terrain)) {
            return invalid('地形已变化，请重新圈选');
        }
        // 建国与普通覆盖共用唯一地图预览层；本 store 的 preview 阶段只会写入建国候选。
        const previewCandidate = preview.candidate as ValidNewCountryCandidate;
        const candidateIssue = candidateConsistencyIssue(previewCandidate);
        if (candidateIssue) return invalid(candidateIssue);

        let ownership;
        try {
            ownership = replayTerritoryOwnership(
                projectStore.project.countries,
                projectStore.activeBranch?.events ?? [],
                projectStore.currentDate,
            );
        } catch {
            return invalid('当前领土状态无法读取，请重新载入项目');
        }
        for (const cellIndex of previewCandidate.cells) {
            if (ownership.ownerIndexByCell[cellIndex] !== UNCLAIMED_OWNER_INDEX) {
                return invalid('候选区域已被其他事件占用，请重新圈选');
            }
        }

        let event: TimelineEvent;
        try {
            event = projectStore.commitCountryFoundation({
                country,
                sourceComponentId: previewCandidate.sourceComponentId,
                stroke: previewCandidate.stroke,
                affectedCells: previewCandidate.affectedCells,
            });
        } catch {
            return invalid('建国事件未能保存，请检查项目后重试');
        }
        const committedCountry = country;
        cancelCreation();
        return Object.freeze({
            status: 'committed',
            country: committedCountry,
            event,
        });
    }

    function cancelCreation(): void {
        territoryPreviewStore.cancelCandidatePreview();
        phase.value = 'idle';
        draftName.value = '';
        targetColor.value = '';
        validationMessage.value = null;
        pendingCountry.value = null;
        drawingError.value = null;
        capturedPointCount.value = 0;
        previewCommitContext = null;
    }

    // 载入另一个项目时，不允许旧项目的瞬时国家草稿继续存在。
    watch(() => projectStore.project.id, cancelCreation, { flush: 'sync' });

    return {
        phase,
        draftName,
        targetColor,
        validationMessage,
        pendingCountry,
        drawingError,
        capturedPointCount,
        isActive,
        beginNaming,
        updateDraftName,
        confirmName,
        beginStroke,
        updateStrokeProgress,
        reportDrawingError,
        showCandidatePreview,
        retryDrawing,
        commitFoundation,
        cancelCreation,
    };
});
