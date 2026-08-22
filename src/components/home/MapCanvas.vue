<template>
    <div ref="containerRef" class="map-canvas-container">
        <canvas
            ref="canvasRef"
            class="map-canvas"
            :class="{
                'is-pan-tool': store.activeTool === 'cursor',
                'is-country-drawing': countryCreationStore.phase === 'drawing' || overlayStore.phase === 'drawing',
            }"
            @contextmenu.prevent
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

const containerRef = ref<HTMLElement | null>(null);
const canvasRef = ref<HTMLCanvasElement | null>(null);
const store = useEditorStore();
const countryCreationStore = useCountryCreationStore();
const overlayStore = useTerritoryOverlayStore();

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

function handlePointerDown(event: PointerEvent): void { drawing.handlePointerDown(event); overlayDrawing.handlePointerDown(event); }
function handlePointerMove(event: PointerEvent): void { drawing.handlePointerMove(event); overlayDrawing.handlePointerMove(event); }
function handlePointerUp(event: PointerEvent): void { drawing.handlePointerUp(event); overlayDrawing.handlePointerUp(event); }
function handlePointerCancel(event: PointerEvent): void { drawing.handlePointerCancel(event); overlayDrawing.handlePointerCancel(event); }
</script>

<style scoped>
.map-canvas-container {
    position: absolute;
    inset: 0;
}

.map-canvas {
    display: block;
    cursor: crosshair;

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
