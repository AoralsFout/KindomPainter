import { onMounted, onUnmounted, watch, type Ref } from 'vue';
import { useTerrainSeed } from '@/composables/useTerrainSeed';
import { MapScene } from '@/map/mapScene';

export function useMapScene(
    containerRef: Ref<HTMLElement | null>,
    canvasRef: Ref<HTMLCanvasElement | null>,
): void {
    const { noise } = useTerrainSeed();
    let mapScene: MapScene | null = null;

    watch(noise, (nextNoise) => {
        mapScene?.rebuildTerrain(nextNoise);
    });

    onMounted(() => {
        const container = containerRef.value;
        const canvas = canvasRef.value;
        if (!container || !canvas) return;
        mapScene = new MapScene(container, canvas, noise.value);
    });

    onUnmounted(() => {
        mapScene?.dispose();
        mapScene = null;
    });
}
