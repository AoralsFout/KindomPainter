<template>
    <div ref="containerRef" class="map-canvas-container">
        <canvas
            ref="canvasRef"
            class="map-canvas"
            tabindex="0"
            role="application"
            aria-label="世界地图画布"
            aria-describedby="map-canvas-help"
            :class="{
                'is-pan-tool': store.activeTool === 'cursor',
                'is-country-drawing': countryCreationStore.phase === 'drawing' || overlayStore.phase === 'drawing',
            }"
            @pointerdown="handlePointerDown"
            @pointermove="handlePointerMove"
            @pointerup="handlePointerUp"
            @pointercancel="handlePointerCancel"
            @lostpointercapture="handlePointerCancel"
        ></canvas>
        <p id="map-canvas-help" class="visually-hidden">左键拖动平移，滚轮缩放，中键水平旋转；按问号查看完整快捷键。</p>
        <output v-if="terrainPickDebugAvailable && terrainPickDebugEnabled" class="terrain-pick-debug">
            <strong>拾取调试</strong>
            <template v-if="terrainPickDebug">
                <span>u {{ terrainPickDebug.u.toFixed(4) }}</span>
                <span>v {{ terrainPickDebug.v.toFixed(4) }}</span>
                <span>y {{ terrainPickDebug.worldY.toFixed(4) }}</span>
            </template>
            <span v-else>移动指针到地形表面</span>
        </output>
    </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { useMapScene } from '@/composables/useMapScene';
import { useEditorStore } from '@/stores/editor';
import { useCountryCreationStore } from '@/stores/countryCreation';
import { useNewCountryDrawing } from '@/composables/useNewCountryDrawing';
import { useTerritoryOverlayDrawing } from '@/composables/useTerritoryOverlayDrawing';
import { useTerritoryOverlayStore } from '@/stores/territoryOverlay';
import { useProjectStore } from '@/stores/project';
import { useCountrySelectionStore } from '@/stores/countrySelection';
import { territoryOwnerAtPoint } from '@/territory/territoryHitTest';
import { UNCLAIMED_COUNTRY_ID } from '@/domain/identity';
import { useContentSelectionStore } from '@/stores/contentSelection';
import { blocksUnmodifiedEditorShortcut } from '@/domain/keyboardShortcuts';

const containerRef = ref<HTMLElement | null>(null);
const canvasRef = ref<HTMLCanvasElement | null>(null);
const store = useEditorStore();
const countryCreationStore = useCountryCreationStore();
const overlayStore = useTerritoryOverlayStore();
const projectStore = useProjectStore();
const countrySelectionStore = useCountrySelectionStore();
const contentSelectionStore = useContentSelectionStore();

// 三维地图场景:地形、光照、海面、天空与摄像机交互
const {
    terrainPickDebugAvailable,
    terrainPickDebugEnabled,
    terrainPickDebug,
    pickTerrain,
    pickRenderedContent,
    setTerritoryStroke,
    exportPng,
} = useMapScene(containerRef, canvasRef);
const drawing = useNewCountryDrawing(canvasRef, pickTerrain, setTerritoryStroke);
const overlayDrawing = useTerritoryOverlayDrawing(canvasRef, pickTerrain, setTerritoryStroke);
let selectionPointerId: number | null = null;
let selectionStartX = 0;
let selectionStartY = 0;
let selectionMoved = false;
let pathDraft: { u: number; v: number }[] = [];
let arrowDraft: { u: number; v: number }[] = [];

function clearPathDraft(): void {
    pathDraft = [];
    setTerritoryStroke([], '#f0a33b');
}

function finishPathDraft(): void {
    if (pathDraft.length < 2) {
        store.reportContentPlacement('', '路径至少需要两个不同落点');
        return;
    }
    try {
        const path = projectStore.commitWorldPath({
            kind: store.path.kind,
            name: store.path.name,
            notes: store.path.notes,
            points: pathDraft,
        });
        countrySelectionStore.clearSelection();
        contentSelectionStore.selectPath(path.id);
        clearPathDraft();
        store.reportContentPlacement(`已完成${path.name || '未命名路径'}`);
    } catch (error) {
        store.reportContentPlacement('', error instanceof Error ? error.message : '路径绘制失败');
    }
}

function clearArrowDraft(): void {
    arrowDraft = [];
    setTerritoryStroke([], '#ef5b47');
}

function handlePointerDown(event: PointerEvent): void {
    if (event.button === 0 && store.activeTool === 'cursor') {
        selectionPointerId = event.pointerId;
        selectionStartX = event.clientX;
        selectionStartY = event.clientY;
        selectionMoved = false;
    }
    if (event.button === 0 && store.activeTool === 'facility') {
        const pick = pickTerrain(event.clientX, event.clientY);
        if (!pick) {
            store.reportContentPlacement('', '请在地图地表内放置设施');
            return;
        }
        try {
            const facility = projectStore.commitFacility({
                name: store.facility.name,
                icon: store.facility.icon,
                color: store.facility.color,
                size: store.facility.size,
                notes: store.facility.notes,
                position: { u: pick.u, v: pick.v },
            });
            countrySelectionStore.clearSelection();
            contentSelectionStore.selectFacility(facility.id);
            store.reportContentPlacement(`已放置${facility.name}`);
        } catch (error) {
            store.reportContentPlacement('', error instanceof Error ? error.message : '设施放置失败');
        }
        return;
    }
    if (event.button === 0 && store.activeTool === 'path') {
        const pick = pickTerrain(event.clientX, event.clientY);
        if (!pick) {
            store.reportContentPlacement('', '请在地图地表内添加路径落点');
            return;
        }
        pathDraft.push({ u: pick.u, v: pick.v });
        setTerritoryStroke(pathDraft, '#f0a33b');
        store.reportContentPlacement(`已添加 ${pathDraft.length} 个落点；按 Enter 或双击完成`);
        if (event.detail >= 2) finishPathDraft();
        return;
    }
    if (event.button === 0 && store.activeTool === 'arrow') {
        const pick = pickTerrain(event.clientX, event.clientY);
        if (!pick) {
            store.reportContentPlacement('', '请在地图地表内放置标注');
            return;
        }
        try {
            if (store.arrow.kind === 'text') {
                const annotation = projectStore.commitWorldAnnotation({ annotation: {
                    kind: 'text', text: store.arrow.label,
                    position: { u: pick.u, v: pick.v }, size: Number(store.arrow.textSize),
                    placement: store.arrow.textPlacement, notes: store.arrow.notes,
                } });
                countrySelectionStore.clearSelection();
                contentSelectionStore.selectAnnotation(annotation.id);
                store.reportContentPlacement(`已放置文字标注“${annotation.kind === 'text' ? annotation.text : store.arrow.label}”`);
            } else {
                arrowDraft.push({ u: pick.u, v: pick.v });
                setTerritoryStroke(arrowDraft, '#ef5b47');
                if (arrowDraft.length < 2) store.reportContentPlacement('已设置箭头起点；请单击终点');
                else {
                    const annotation = projectStore.commitWorldAnnotation({ annotation: {
                        kind: 'arrow', name: store.arrow.label,
                        points: arrowDraft, notes: store.arrow.notes,
                    } });
                    countrySelectionStore.clearSelection();
                    contentSelectionStore.selectAnnotation(annotation.id);
                    clearArrowDraft();
                    store.reportContentPlacement(`已创建${annotation.kind === 'arrow' ? annotation.name || '未命名箭头' : '箭头'}`);
                }
            }
        } catch (error) {
            store.reportContentPlacement('', error instanceof Error ? error.message : '标注创建失败');
        }
        return;
    }
    drawing.handlePointerDown(event);
    overlayDrawing.handlePointerDown(event);
}

function handlePointerMove(event: PointerEvent): void {
    if (event.pointerId === selectionPointerId
        && Math.hypot(event.clientX - selectionStartX, event.clientY - selectionStartY) > 5) {
        selectionMoved = true;
    }
    drawing.handlePointerMove(event);
    overlayDrawing.handlePointerMove(event);
}

function handlePointerUp(event: PointerEvent): void {
    drawing.handlePointerUp(event);
    overlayDrawing.handlePointerUp(event);
    if (event.pointerId !== selectionPointerId) return;
    selectionPointerId = null;
    if (selectionMoved || store.activeTool !== 'cursor') return;
    const pick = pickTerrain(event.clientX, event.clientY);
    const branch = projectStore.activeBranch;
    if (!pick || !branch) return;
    const renderedContent = pickRenderedContent(event.clientX, event.clientY, pick);
    if (renderedContent?.kind === 'facility') {
        countrySelectionStore.clearSelection();
        contentSelectionStore.selectFacility(renderedContent.id);
        store.openRightPanelTab('inspector');
        return;
    }
    if (renderedContent?.kind === 'annotation') {
        countrySelectionStore.clearSelection();
        contentSelectionStore.selectAnnotation(renderedContent.id);
        store.openRightPanelTab('inspector');
        return;
    }
    if (renderedContent?.kind === 'path') {
        countrySelectionStore.clearSelection();
        contentSelectionStore.selectPath(renderedContent.id);
        store.openRightPanelTab('inspector');
        return;
    }
    contentSelectionStore.clear();
    const ownership = projectStore.replayTerritoryAtCursor();
    const ownerId = territoryOwnerAtPoint(ownership, pick);
    if (!ownerId || ownerId === UNCLAIMED_COUNTRY_ID) countrySelectionStore.clearSelection();
    else {
        contentSelectionStore.clear();
        countrySelectionStore.selectCountry(ownerId);
        store.openRightPanelTab('inspector');
    }
}

function handleContentKeydown(event: KeyboardEvent): void {
    if (blocksUnmodifiedEditorShortcut(event)) return;
    if (store.activeTool === 'path' && event.key === 'Enter') {
        event.preventDefault();
        finishPathDraft();
    } else if (store.activeTool === 'path' && event.key === 'Escape') {
        event.preventDefault();
        clearPathDraft();
        store.reportContentPlacement('已取消当前路径');
    } else if (store.activeTool === 'arrow' && event.key === 'Escape') {
        event.preventDefault();
        clearArrowDraft();
        store.reportContentPlacement('已取消当前箭头');
    }
}

watch(() => store.activeTool, (tool) => {
    if (tool !== 'path') clearPathDraft();
    if (tool !== 'arrow') clearArrowDraft();
});
watch(() => store.arrow.kind, () => clearArrowDraft());
onMounted(() => window.addEventListener('keydown', handleContentKeydown));
onUnmounted(() => window.removeEventListener('keydown', handleContentKeydown));

defineExpose({ exportPng });

function handlePointerCancel(event: PointerEvent): void {
    if (event.pointerId === selectionPointerId) selectionPointerId = null;
    drawing.handlePointerCancel(event);
    overlayDrawing.handlePointerCancel(event);
}
</script>

<style scoped>
.map-canvas-container {
    position: absolute;
    inset: 0;
}

.map-canvas {
    display: block;
    cursor: crosshair;
    touch-action: none;
    overscroll-behavior: none;

    &.is-pan-tool {
        cursor: grab;
    }

    &.is-country-drawing {
        cursor: crosshair;
        touch-action: none;
    }
}

.terrain-pick-debug {
    position: absolute;
    top: 1vw;
    left: 50%;
    z-index: 2;
    display: flex;
    gap: 0.65vw;
    align-items: center;
    padding: 0.4vw 0.65vw;
    color: #ffeaf2;
    font: 600 0.72vw/1.2 monospace;
    pointer-events: none;
    background: rgb(42 17 32 / 88%);
    border: 1px solid #ff6da5;
    border-radius: 0.35vw;
    transform: translateX(-50%);
}

.visually-hidden { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
</style>
