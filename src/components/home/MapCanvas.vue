<template>
    <div ref="containerRef" class="map-canvas-container">
        <canvas
            ref="canvasRef"
            class="map-canvas"
            :class="{ 'is-pan-tool': store.activeTool === 'cursor' }"
            @contextmenu.prevent
        ></canvas>
    </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useMapScene } from '@/composables/useMapScene';
import { useEditorStore } from '@/stores/editor';

const containerRef = ref<HTMLElement | null>(null);
const canvasRef = ref<HTMLCanvasElement | null>(null);
const store = useEditorStore();

// 三维地图场景:地形、光照、海面、天空与摄像机交互
useMapScene(containerRef, canvasRef);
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
}
</style>
