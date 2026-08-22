import { onMounted, onUnmounted, watch, type Ref } from 'vue';
import { storeToRefs } from 'pinia';
import type { NormalizedPoint, WorldProject } from '@/domain/model';
import type { TerrainPickResult } from '@/map/terrainPicker';
import { TerritoryStrokeCapture } from '@/map/territoryStrokeCapture';
import { useEditorStore } from '@/stores/editor';
import { useProjectStore } from '@/stores/project';
import { useTerrainSettingsStore } from '@/stores/terrainSettings';
import { useTerritoryDerivedStore } from '@/stores/territoryDerived';
import { useTerritoryOverlayStore } from '@/stores/territoryOverlay';
import { calculateTerritoryOverlayCandidate, territoryOverlayCandidateInvalidMessage } from '@/territory/overlayCandidate';
import { replayTerritoryOwnership } from '@/territory/ownershipReplay';
import type { TerritoryLandMask } from '@/territory/landMask';
import type { TerritoryOwnershipGrid } from '@/territory/ownershipGrid';

interface DrawingContext {
    readonly terrainKey: string;
    readonly landMask: TerritoryLandMask;
    readonly ownership: TerritoryOwnershipGrid;
    readonly projectSnapshot: WorldProject;
    readonly branchId: string;
    readonly year: number;
    readonly targetCountryId: string;
}

type Picker = (clientX: number, clientY: number) => TerrainPickResult | null;
type StrokeDisplay = (points: readonly NormalizedPoint[], color: string) => void;

export function useTerritoryOverlayDrawing(
    canvasRef: Ref<HTMLCanvasElement | null>,
    pickTerrain: Picker,
    setTerritoryStroke: StrokeDisplay,
) {
    const editorStore = useEditorStore();
    const projectStore = useProjectStore();
    const terrainStore = useTerrainSettingsStore();
    const derivedStore = useTerritoryDerivedStore();
    const overlayStore = useTerritoryOverlayStore();
    const { phase, targetCountryId, targetColor } = storeToRefs(overlayStore);
    const capture = new TerritoryStrokeCapture();
    let activePointerId: number | null = null;
    let context: DrawingContext | null = null;
    const clear = () => setTerritoryStroke([], '#FFFFFF');

    watch(phase, (next, previous) => {
        if (next === 'idle' || (next === 'drawing' && previous === 'preview')) {
            capture.cancel();
            activePointerId = null;
            context = null;
            clear();
        }
    });

    function point(pick: TerrainPickResult | null): NormalizedPoint | null {
        return pick ? { u: pick.u, v: pick.v } : null;
    }

    function handlePointerDown(event: PointerEvent): void {
        if (event.button !== 0 || event.isPrimary === false || activePointerId !== null
            || editorStore.activeTool !== 'country' || phase.value !== 'drawing'
            || !targetCountryId.value) return;
        event.preventDefault();
        if (terrainStore.isPreviewing) return overlayStore.reportDrawingError('请先应用或放弃地形预览');
        if (projectStore.currentEventId) return overlayStore.reportDrawingError('当前正定位到历史事件；请将时间线拖到年份末后再创作');
        const derived = derivedStore.data;
        if (derivedStore.status !== 'ready' || !derived) return overlayStore.reportDrawingError('领土数据仍在准备，请稍后重试');
        const start = point(pickTerrain(event.clientX, event.clientY));
        if (!start) return overlayStore.reportDrawingError('请从地图地形内开始画线');
        let ownership: TerritoryOwnershipGrid;
        try {
            ownership = replayTerritoryOwnership(projectStore.project.countries, projectStore.activeBranch?.events ?? [], projectStore.currentDate);
        } catch {
            return overlayStore.reportDrawingError('当前领土状态无法读取，请重新载入项目');
        }
        context = {
            terrainKey: derived.terrainKey,
            landMask: derived.landMask,
            ownership,
            projectSnapshot: projectStore.project,
            branchId: projectStore.activeBranchId,
            year: projectStore.currentDate.year,
            targetCountryId: targetCountryId.value,
        };
        activePointerId = event.pointerId;
        capture.begin(start);
        overlayStore.beginStroke();
        setTerritoryStroke(capture.currentPoints, targetColor.value);
        try { canvasRef.value?.setPointerCapture(event.pointerId); } catch { /* window 事件负责清理 */ }
    }

    function handlePointerMove(event: PointerEvent): void {
        if (event.pointerId !== activePointerId || !capture.isCapturing) return;
        event.preventDefault();
        capture.append(point(pickTerrain(event.clientX, event.clientY)));
        overlayStore.updateStrokeProgress(capture.pointCount);
        setTerritoryStroke(capture.currentPoints, targetColor.value);
    }

    function release(pointerId: number): void {
        try {
            if (canvasRef.value?.hasPointerCapture(pointerId)) canvasRef.value.releasePointerCapture(pointerId);
        } catch { /* DOM 已卸载时无需处理 */ }
    }

    function handlePointerUp(event: PointerEvent): void {
        if (event.pointerId !== activePointerId || !capture.isCapturing) return;
        event.preventDefault();
        const drawingContext = context;
        const result = capture.finish(point(pickTerrain(event.clientX, event.clientY)));
        activePointerId = null;
        context = null;
        release(event.pointerId);
        if (!drawingContext) return overlayStore.reportDrawingError('画线上下文已失效，请重试');
        if (result.status === 'invalid') {
            clear();
            return overlayStore.reportDrawingError(result.reason === 'left-map' ? '轨迹必须始终位于地图地形内' : '轨迹采样点过多，请缩短画线');
        }
        if (terrainStore.isPreviewing || derivedStore.data?.terrainKey !== drawingContext.terrainKey
            || projectStore.project !== drawingContext.projectSnapshot
            || projectStore.activeBranchId !== drawingContext.branchId
            || projectStore.currentDate.year !== drawingContext.year
            || targetCountryId.value !== drawingContext.targetCountryId) {
            clear();
            return overlayStore.reportDrawingError('画线期间项目、年份、目标或地形已变化，请重试');
        }
        let candidate;
        try {
            candidate = calculateTerritoryOverlayCandidate({
                landMask: drawingContext.landMask,
                ownership: drawingContext.ownership,
                targetCountryId: drawingContext.targetCountryId,
                stroke: result.points,
            });
        } catch {
            clear();
            return overlayStore.reportDrawingError('无法计算本次领土候选，请重新尝试');
        }
        if (candidate.status === 'invalid') {
            setTerritoryStroke(result.points, '#C2413B');
            return overlayStore.reportDrawingError(territoryOverlayCandidateInvalidMessage(candidate.reason));
        }
        setTerritoryStroke(candidate.stroke, targetColor.value);
        overlayStore.showCandidatePreview(candidate, drawingContext.terrainKey);
    }

    function handlePointerCancel(event: PointerEvent): void {
        if (event.pointerId !== activePointerId) return;
        activePointerId = null;
        release(event.pointerId);
        capture.cancel();
        context = null;
        clear();
        overlayStore.reportDrawingError('画线已中断，请重新尝试');
    }

    onMounted(() => {
        window.addEventListener('pointerup', handlePointerUp);
        window.addEventListener('pointercancel', handlePointerCancel);
    });
    onUnmounted(() => {
        window.removeEventListener('pointerup', handlePointerUp);
        window.removeEventListener('pointercancel', handlePointerCancel);
        capture.cancel();
        clear();
    });
    return { handlePointerDown, handlePointerMove, handlePointerUp, handlePointerCancel };
}
