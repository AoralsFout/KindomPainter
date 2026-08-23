<template>
    <div ref="containerRef" class="map-canvas-container">
        <canvas
            ref="canvasRef"
            class="map-canvas"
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
import { ref } from 'vue';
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
import { replayWorldContent } from '@/domain/contentReplay';
import { facilityAtPoint } from '@/territory/contentHitTest';
import { useContentSelectionStore } from '@/stores/contentSelection';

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
    setTerritoryStroke,
} = useMapScene(containerRef, canvasRef);
const drawing = useNewCountryDrawing(canvasRef, pickTerrain, setTerritoryStroke);
const overlayDrawing = useTerritoryOverlayDrawing(canvasRef, pickTerrain, setTerritoryStroke);
let selectionPointerId: number | null = null;
let selectionStartX = 0;
let selectionStartY = 0;
let selectionMoved = false;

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
                kind: store.facility.kind,
                name: store.facility.name,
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
    const content = replayWorldContent(
        projectStore.visibleEvents,
        projectStore.currentDate,
        projectStore.currentEventId,
    );
    const facility = facilityAtPoint(content.facilities, pick);
    if (facility) {
        countrySelectionStore.clearSelection();
        contentSelectionStore.selectFacility(facility.id);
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
</style>
