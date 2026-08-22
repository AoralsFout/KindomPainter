import { computed, onMounted, onUnmounted, readonly, shallowRef, watch, type Ref } from 'vue';
import { storeToRefs } from 'pinia';
import { MapScene } from '@/map/mapScene';
import { useEditorStore } from '@/stores/editor';
import { useTerrainSettingsStore } from '@/stores/terrainSettings';
import { useTerritoryDerivedStore } from '@/stores/territoryDerived';
import { useTerritoryPreviewStore } from '@/stores/territoryPreview';
import { terrainMeshResolution } from '@/terrain/quality';
import { TerrainRebuildScheduler } from '@/map/terrainRebuildScheduler';
import { resolveTerrainPickDebugEnabled } from '@/map/terrainPickDebug';
import type { TerrainPickResult } from '@/map/terrainPicker';
import type { NormalizedPoint } from '@/domain/model';

export interface MapSceneBindings {
    terrainPickDebugAvailable: boolean;
    terrainPickDebugEnabled: Readonly<Ref<boolean>>;
    terrainPickDebug: Readonly<Ref<TerrainPickResult | null>>;
    pickTerrain(clientX: number, clientY: number): TerrainPickResult | null;
    setTerritoryStroke(points: readonly NormalizedPoint[], color: string): void;
}

export function useMapScene(
    containerRef: Ref<HTMLElement | null>,
    canvasRef: Ref<HTMLCanvasElement | null>,
): MapSceneBindings {
    const editorStore = useEditorStore();
    const terrainSettingsStore = useTerrainSettingsStore();
    const territoryDerivedStore = useTerritoryDerivedStore();
    const territoryPreviewStore = useTerritoryPreviewStore();
    const {
        activeTool,
        terrainMeshQuality,
        terrainPickDebugEnabled: requestedTerrainPickDebug,
    } = storeToRefs(editorStore);
    const { effectiveTerrain, isPreviewing } = storeToRefs(terrainSettingsStore);
    const { data: territoryDerivedData, status: territoryDerivedStatus } = storeToRefs(
        territoryDerivedStore,
    );
    const { activePreview } = storeToRefs(territoryPreviewStore);
    const sceneInput = computed(() => ({
        terrain: effectiveTerrain.value,
        resolution: terrainMeshResolution(isPreviewing.value ? 'verylow' : terrainMeshQuality.value),
    }));
    const territoryPreviewInput = computed(() => {
        const preview = activePreview.value;
        const derivedData = territoryDerivedData.value;
        if (!preview
            || isPreviewing.value
            || territoryDerivedStatus.value !== 'ready'
            || !derivedData
            || preview.sourceTerrainKey !== derivedData.terrainKey) {
            return null;
        }
        return {
            candidateBits: preview.candidate.previewBits,
            landBits: derivedData.landMask.bits,
            color: preview.targetColor,
        };
    });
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

    watch(territoryPreviewInput, (input) => {
        mapScene?.setTerritoryPreview(input);
    });

    watch(activeTool, (tool) => {
        mapScene?.setPanEnabled(tool === 'cursor');
    });

    const pickTerrain = (clientX: number, clientY: number): TerrainPickResult | null => (
        mapScene?.pickTerrain(clientX, clientY) ?? null
    );
    const setTerritoryStroke = (points: readonly NormalizedPoint[], color: string): void => {
        mapScene?.setTerritoryStroke(points, color);
    };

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
        mapScene.setTerritoryPreview(territoryPreviewInput.value);
        mapScene.setPanEnabled(activeTool.value === 'cursor');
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
        pickTerrain,
        setTerritoryStroke,
    };
}
