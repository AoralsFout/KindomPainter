import { onMounted, onUnmounted, watch, type Ref } from 'vue';
import { storeToRefs } from 'pinia';
import type { NormalizedPoint, WorldProject } from '@/domain/model';
import type { TerrainPickResult } from '@/map/terrainPicker';
import { TerritoryStrokeCapture } from '@/map/territoryStrokeCapture';
import { useCountryCreationStore } from '@/stores/countryCreation';
import { useEditorStore } from '@/stores/editor';
import { useProjectStore } from '@/stores/project';
import { useTerrainSettingsStore } from '@/stores/terrainSettings';
import { useTerritoryDerivedStore } from '@/stores/territoryDerived';
import { calculateNewCountryCandidate } from '@/territory/newCountryCandidate';
import { newCountryCandidateInvalidMessage } from '@/territory/newCountryCandidateMessage';
import { replayTerritoryOwnership } from '@/territory/ownershipReplay';
import type { TerritoryLandMask } from '@/territory/landMask';
import type { TerritoryOwnershipGrid } from '@/territory/ownershipGrid';

interface CountryDrawingContext {
    readonly terrainKey: string;
    readonly landMask: TerritoryLandMask;
    readonly ownership: TerritoryOwnershipGrid;
    readonly projectSnapshot: WorldProject;
    readonly activeBranchId: string;
    readonly currentYear: number;
}

export interface NewCountryDrawingBindings {
    handlePointerDown(event: PointerEvent): void;
    handlePointerMove(event: PointerEvent): void;
    handlePointerUp(event: PointerEvent): void;
    handlePointerCancel(event: PointerEvent): void;
}

type TerrainPicker = (clientX: number, clientY: number) => TerrainPickResult | null;
type StrokeDisplay = (points: readonly NormalizedPoint[], color: string) => void;

function normalizedPoint(pick: TerrainPickResult | null): NormalizedPoint | null {
    return pick ? { u: pick.u, v: pick.v } : null;
}

export function useNewCountryDrawing(
    canvasRef: Ref<HTMLCanvasElement | null>,
    pickTerrain: TerrainPicker,
    setTerritoryStroke: StrokeDisplay,
): NewCountryDrawingBindings {
    const editorStore = useEditorStore();
    const projectStore = useProjectStore();
    const terrainSettingsStore = useTerrainSettingsStore();
    const territoryDerivedStore = useTerritoryDerivedStore();
    const countryCreationStore = useCountryCreationStore();
    const { phase, pendingCountry } = storeToRefs(countryCreationStore);
    const capture = new TerritoryStrokeCapture();
    let activePointerId: number | null = null;
    let drawingContext: CountryDrawingContext | null = null;

    const clearStroke = (): void => setTerritoryStroke([], '#FFFFFF');

    watch(phase, (nextPhase, previousPhase) => {
        if (nextPhase === 'idle' || nextPhase === 'naming'
            || (nextPhase === 'drawing' && previousPhase === 'preview')) {
            capture.cancel();
            activePointerId = null;
            drawingContext = null;
            clearStroke();
        }
    });

    function reportError(message: string): void {
        countryCreationStore.reportDrawingError(message);
    }

    function handlePointerDown(event: PointerEvent): void {
        if (event.button !== 0
            || event.isPrimary === false
            || activePointerId !== null
            || editorStore.activeTool !== 'country'
            || phase.value !== 'drawing'
            || !pendingCountry.value) return;
        event.preventDefault();
        if (terrainSettingsStore.isPreviewing) {
            reportError('请先应用或放弃地形预览，再圈定国家');
            return;
        }
        if (projectStore.currentEventId) {
            reportError('当前正定位到历史事件；请将时间线拖到年份末后再创作');
            return;
        }
        const derivedData = territoryDerivedStore.data;
        if (territoryDerivedStore.status !== 'ready' || !derivedData) {
            reportError('领土数据仍在准备，请稍后重试');
            return;
        }
        const start = normalizedPoint(pickTerrain(event.clientX, event.clientY));
        if (!start) {
            reportError('请从地图地形内开始画线');
            return;
        }
        try {
            drawingContext = {
                terrainKey: derivedData.terrainKey,
                landMask: derivedData.landMask,
                ownership: replayTerritoryOwnership(
                    projectStore.project.countries,
                    projectStore.activeBranch?.events ?? [],
                    projectStore.currentDate,
                ),
                projectSnapshot: projectStore.project,
                activeBranchId: projectStore.activeBranchId,
                currentYear: projectStore.currentDate.year,
            };
        } catch {
            reportError('当前领土状态无法读取，请重新载入项目');
            return;
        }
        activePointerId = event.pointerId;
        capture.begin(start);
        countryCreationStore.beginStroke();
        setTerritoryStroke(capture.currentPoints, pendingCountry.value.color);
        try {
            canvasRef.value?.setPointerCapture(event.pointerId);
        } catch {
            // 浏览器可能在指针已提前结束时拒绝捕获；window/pointercancel 仍会清理。
        }
    }

    function handlePointerMove(event: PointerEvent): void {
        if (event.pointerId !== activePointerId || !capture.isCapturing) return;
        event.preventDefault();
        capture.append(normalizedPoint(pickTerrain(event.clientX, event.clientY)));
        countryCreationStore.updateStrokeProgress(capture.pointCount);
        const color = pendingCountry.value?.color ?? '#FFFFFF';
        setTerritoryStroke(capture.currentPoints, color);
    }

    function releasePointer(pointerId: number): void {
        try {
            if (canvasRef.value?.hasPointerCapture(pointerId)) {
                canvasRef.value.releasePointerCapture(pointerId);
            }
        } catch {
            // DOM 卸载或浏览器已自动释放时无需额外处理。
        }
    }

    function handlePointerUp(event: PointerEvent): void {
        if (event.pointerId !== activePointerId || !capture.isCapturing) return;
        event.preventDefault();
        const context = drawingContext;
        const result = capture.finish(normalizedPoint(pickTerrain(event.clientX, event.clientY)));
        activePointerId = null;
        releasePointer(event.pointerId);
        drawingContext = null;
        if (!context) {
            clearStroke();
            reportError('画线上下文已失效，请重试');
            return;
        }
        if (terrainSettingsStore.isPreviewing
            || territoryDerivedStore.status !== 'ready'
            || territoryDerivedStore.data?.terrainKey !== context.terrainKey
            || projectStore.project !== context.projectSnapshot
            || projectStore.activeBranchId !== context.activeBranchId
            || projectStore.currentDate.year !== context.currentYear) {
            clearStroke();
            reportError('画线期间项目、年份或地形已变化，请重新圈选');
            return;
        }
        if (result.status === 'invalid') {
            clearStroke();
            reportError(result.reason === 'left-map'
                ? '轨迹必须始终位于地图地形内'
                : '轨迹采样点过多，请缩短画线后重试');
            return;
        }
        let candidate;
        try {
            candidate = calculateNewCountryCandidate({
                landMask: context.landMask,
                ownership: context.ownership,
                stroke: result.points,
            });
        } catch {
            clearStroke();
            reportError('无法计算本次领土候选，请重新尝试');
            return;
        }
        if (candidate.status === 'invalid') {
            setTerritoryStroke(result.points, '#C2413B');
            reportError(newCountryCandidateInvalidMessage(candidate.reason));
            return;
        }
        const closedStroke = [...candidate.stroke, candidate.stroke[0]!];
        setTerritoryStroke(closedStroke, pendingCountry.value?.color ?? '#FFFFFF');
        countryCreationStore.showCandidatePreview(candidate, context.terrainKey);
    }

    function handlePointerCancel(event: PointerEvent): void {
        if (event.pointerId !== activePointerId) return;
        activePointerId = null;
        releasePointer(event.pointerId);
        capture.cancel();
        drawingContext = null;
        clearStroke();
        reportError('画线已中断，请重新尝试');
    }

    onMounted(() => {
        window.addEventListener('pointerup', handlePointerUp);
        window.addEventListener('pointercancel', handlePointerCancel);
    });

    onUnmounted(() => {
        window.removeEventListener('pointerup', handlePointerUp);
        window.removeEventListener('pointercancel', handlePointerCancel);
        capture.cancel();
        activePointerId = null;
        drawingContext = null;
        clearStroke();
    });

    return {
        handlePointerDown,
        handlePointerMove,
        handlePointerUp,
        handlePointerCancel,
    };
}
