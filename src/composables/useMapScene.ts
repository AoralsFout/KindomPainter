import { computed, onMounted, onUnmounted, watch, type Ref } from 'vue';
import { storeToRefs } from 'pinia';
import { MapScene } from '@/map/mapScene';
import { useEditorStore } from '@/stores/editor';
import { useProjectStore } from '@/stores/project';
import { terrainMeshResolution } from '@/terrain/quality';

export function useMapScene(
    containerRef: Ref<HTMLElement | null>,
    canvasRef: Ref<HTMLCanvasElement | null>,
): void {
    const projectStore = useProjectStore();
    const editorStore = useEditorStore();
    const { project } = storeToRefs(projectStore);
    const { terrainMeshQuality } = storeToRefs(editorStore);
    const sceneInput = computed(() => ({
        terrain: project.value.terrain,
        resolution: terrainMeshResolution(terrainMeshQuality.value),
    }));
    let mapScene: MapScene | null = null;

    watch(sceneInput, ({ terrain, resolution }) => {
        mapScene?.rebuildTerrain(terrain, resolution);
    }, { deep: true });

    onMounted(() => {
        const container = containerRef.value;
        const canvas = canvasRef.value;
        if (!container || !canvas) return;
        const { terrain, resolution } = sceneInput.value;
        mapScene = new MapScene(container, canvas, terrain, resolution);
    });

    onUnmounted(() => {
        mapScene?.dispose();
        mapScene = null;
    });
}
