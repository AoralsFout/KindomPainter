import { computed, onMounted, onUnmounted, readonly, shallowRef, watch, type Ref } from 'vue';
import { storeToRefs } from 'pinia';
import { MapScene } from '@/map/mapScene';
import { useEditorStore } from '@/stores/editor';
import { useTerrainSettingsStore } from '@/stores/terrainSettings';
import { terrainMeshResolution } from '@/terrain/quality';
import { TerrainRebuildScheduler } from '@/map/terrainRebuildScheduler';
import { resolveTerrainPickDebugEnabled } from '@/map/terrainPickDebug';
import type { TerrainPickResult } from '@/map/terrainPicker';

export interface MapSceneBindings {
    terrainPickDebugAvailable: boolean;
    terrainPickDebugEnabled: Readonly<Ref<boolean>>;
    terrainPickDebug: Readonly<Ref<TerrainPickResult | null>>;
}

export function useMapScene(
    containerRef: Ref<HTMLElement | null>,
    canvasRef: Ref<HTMLCanvasElement | null>,
): MapSceneBindings {
    const editorStore = useEditorStore();
    const terrainSettingsStore = useTerrainSettingsStore();
    const { terrainMeshQuality, terrainPickDebugEnabled: requestedTerrainPickDebug } = storeToRefs(editorStore);
    const { effectiveTerrain, isPreviewing } = storeToRefs(terrainSettingsStore);
    const sceneInput = computed(() => ({
        terrain: effectiveTerrain.value,
        resolution: terrainMeshResolution(isPreviewing.value ? 'verylow' : terrainMeshQuality.value),
    }));
    let mapScene: MapScene | null = null;
    const terrainPickDebugAvailable = import.meta.env.DEV;
    const terrainPickDebugEnabled = computed(() => resolveTerrainPickDebugEnabled(
        requestedTerrainPickDebug.value,
        terrainPickDebugAvailable,
    ));
    const terrainPickDebug = shallowRef<TerrainPickResult | null>(null);
    const rebuildScheduler = new TerrainRebuildScheduler((terrain, resolution) => {
        mapScene?.rebuildTerrain(terrain, resolution);
    });

    watch(sceneInput, ({ terrain, resolution }) => {
        rebuildScheduler.schedule(terrain, resolution);
    }, { deep: true });

    watch(terrainPickDebugEnabled, (enabled) => {
        mapScene?.setTerrainPickDebugEnabled(enabled);
        if (!enabled) terrainPickDebug.value = null;
    });

    const handleTerrainPickDebug = (event: PointerEvent): void => {
        if (!terrainPickDebugEnabled.value) return;
        terrainPickDebug.value = mapScene?.updateTerrainPickDebug(event.clientX, event.clientY) ?? null;
    };

    const clearTerrainPickDebug = (): void => {
        mapScene?.clearTerrainPickDebug();
        terrainPickDebug.value = null;
    };

    onMounted(() => {
        const container = containerRef.value;
        const canvas = canvasRef.value;
        if (!container || !canvas) return;
        const { terrain, resolution } = sceneInput.value;
        mapScene = new MapScene(container, canvas, terrain, resolution, terrainPickDebugAvailable);
        mapScene.setTerrainPickDebugEnabled(terrainPickDebugEnabled.value);
        if (terrainPickDebugAvailable) {
            canvas.addEventListener('pointermove', handleTerrainPickDebug);
            canvas.addEventListener('pointerleave', clearTerrainPickDebug);
        }
    });

    onUnmounted(() => {
        rebuildScheduler.dispose();
        const canvas = canvasRef.value;
        if (canvas && terrainPickDebugAvailable) {
            canvas.removeEventListener('pointermove', handleTerrainPickDebug);
            canvas.removeEventListener('pointerleave', clearTerrainPickDebug);
        }
        mapScene?.dispose();
        mapScene = null;
    });

    return {
        terrainPickDebugAvailable,
        terrainPickDebugEnabled: readonly(terrainPickDebugEnabled),
        terrainPickDebug: readonly(terrainPickDebug),
    };
}
