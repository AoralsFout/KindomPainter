import { computed, onMounted, onUnmounted, readonly, shallowRef, watch, type Ref } from 'vue';
import { storeToRefs } from 'pinia';
import { MapScene } from '@/map/mapScene';
import { useEditorStore } from '@/stores/editor';
import { useProjectStore } from '@/stores/project';
import { useTerrainSettingsStore } from '@/stores/terrainSettings';
import { useTerritoryDerivedStore } from '@/stores/territoryDerived';
import { useTerritoryPreviewStore } from '@/stores/territoryPreview';
import { terrainMeshResolution } from '@/terrain/quality';
import { TerrainRebuildScheduler } from '@/map/terrainRebuildScheduler';
import { resolveTerrainPickDebugEnabled } from '@/map/terrainPickDebug';
import type { TerrainPickResult } from '@/map/terrainPicker';
import type { NormalizedPoint } from '@/domain/model';
import { replayTerritoryHistory } from '@/territory/ownershipReplay';
import { TERRITORY_GRID_CELL_COUNT } from '@/territory/gridConfig';
import { replayCountryNames } from '@/domain/countryNameHistory';
import { replayWorldContent } from '@/domain/contentReplay';
import { useContentSelectionStore } from '@/stores/contentSelection';
import type { MapExportOptions } from '@/map/mapExport';
import type { RenderedContentPick } from '@/map/contentRaycast';

export interface MapSceneBindings {
    terrainPickDebugAvailable: boolean;
    terrainPickDebugEnabled: Readonly<Ref<boolean>>;
    terrainPickDebug: Readonly<Ref<TerrainPickResult | null>>;
    pickTerrain(clientX: number, clientY: number): TerrainPickResult | null;
    pickRenderedContent(clientX: number, clientY: number, terrainPick: TerrainPickResult): RenderedContentPick | null;
    setTerritoryStroke(points: readonly NormalizedPoint[], color: string): void;
    exportPng(options: MapExportOptions): Promise<Blob>;
}

export function useMapScene(
    containerRef: Ref<HTMLElement | null>,
    canvasRef: Ref<HTMLCanvasElement | null>,
): MapSceneBindings {
    const editorStore = useEditorStore();
    const projectStore = useProjectStore();
    const terrainSettingsStore = useTerrainSettingsStore();
    const territoryDerivedStore = useTerritoryDerivedStore();
    const territoryPreviewStore = useTerritoryPreviewStore();
    const contentSelectionStore = useContentSelectionStore();
    const {
        activeTool,
        terrainMeshQuality,
        terrainPickDebugEnabled: requestedTerrainPickDebug,
        mapLayerVisibility,
        countryLabelDensity,
    } = storeToRefs(editorStore);
    const { effectiveTerrain, isPreviewing } = storeToRefs(terrainSettingsStore);
    const { project, activeBranch, visibleEvents, currentDate, currentEventId } = storeToRefs(projectStore);
    const { data: territoryDerivedData, status: territoryDerivedStatus } = storeToRefs(
        territoryDerivedStore,
    );
    const { activePreview } = storeToRefs(territoryPreviewStore);
    const { selectedFacilityId, selectedPathId, selectedAnnotationId } = storeToRefs(contentSelectionStore);
    const sceneInput = computed(() => ({
        terrain: effectiveTerrain.value,
        resolution: terrainMeshResolution(isPreviewing.value ? 'verylow' : terrainMeshQuality.value),
    }));
    const territoryPreviewInput = computed(() => {
        const preview = activePreview.value;
        const derivedData = territoryDerivedData.value;
        if (isPreviewing.value
            || territoryDerivedStatus.value !== 'ready'
            || !derivedData
        ) {
            return null;
        }
        if (preview && preview.sourceTerrainKey === derivedData.terrainKey) {
            return { candidateBits: preview.candidate.previewBits, landBits: derivedData.landMask.bits, color: preview.targetColor };
        }
        const branch = activeBranch.value;
        const eventId = currentEventId.value;
        if (!branch || !eventId) return null;
        const event = visibleEvents.value.find((item) => item.id === eventId);
        if (!event) return null;
        const delta = replayTerritoryHistory(project.value.countries, visibleEvents.value, event.at)
            .deltas.find((item) => item.eventId === eventId);
        if (!delta || delta.changedCells.length === 0) return null;
        const bits = new Uint8Array(Math.ceil(TERRITORY_GRID_CELL_COUNT / 8));
        for (const cellIndex of delta.changedCells) bits[cellIndex >>> 3] = bits[cellIndex >>> 3]! | (1 << (cellIndex & 7));
        return { candidateBits: bits, landBits: derivedData.landMask.bits, color: '#FBBF24' };
    });
    const territoryOwnershipInput = computed(() => {
        const derivedData = territoryDerivedData.value;
        const branch = activeBranch.value;
        if (isPreviewing.value
            || territoryDerivedStatus.value !== 'ready'
            || !derivedData
            || !branch
            || project.value.countries.length === 0) {
            return null;
        }
        const ownership = projectStore.replayTerritoryAtCursor();
        const names = replayCountryNames(
            project.value.countries,
            visibleEvents.value,
            currentDate.value,
            currentEventId.value,
        );
        if (!ownership.ownerIndexByCell.some((ownerIndex) => ownerIndex !== 0)) return null;
        return {
            ownership,
            landBits: derivedData.landMask.bits,
            countries: project.value.countries.map(({ id, name, color }) => ({
                id,
                name: names.get(id) ?? name,
                color,
            })),
        };
    });
    const facilityInput = computed(() => ({
        facilities: replayWorldContent(
            visibleEvents.value,
            currentDate.value,
            currentEventId.value,
        ).facilities,
        selectedId: selectedFacilityId.value,
    }));
    const pathInput = computed(() => ({
        paths: replayWorldContent(visibleEvents.value, currentDate.value, currentEventId.value).paths,
        selectedId: selectedPathId.value,
    }));
    const annotationInput = computed(() => ({
        annotations: replayWorldContent(visibleEvents.value, currentDate.value, currentEventId.value).annotations,
        selectedId: selectedAnnotationId.value,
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

    watch(territoryPreviewInput, (input) => {
        mapScene?.setTerritoryPreview(input);
    });

    watch(territoryOwnershipInput, (input) => {
        mapScene?.setTerritoryOwnership(input);
    });

    watch(facilityInput, ({ facilities, selectedId }) => {
        mapScene?.setFacilities(facilities, selectedId);
    });
    watch(pathInput, ({ paths, selectedId }) => {
        mapScene?.setWorldPaths(paths, selectedId);
    });
    watch(annotationInput, ({ annotations, selectedId }) => {
        mapScene?.setAnnotations(annotations, selectedId);
    });
    watch(mapLayerVisibility, (visibility) => {
        mapScene?.setLayerVisibility(visibility);
    }, { deep: true });
    watch(countryLabelDensity, (density) => {
        mapScene?.setCountryLabelDensity(density);
    });

    watch(activeTool, (tool) => {
        mapScene?.setPanEnabled(tool === 'cursor');
    });

    const pickTerrain = (clientX: number, clientY: number): TerrainPickResult | null => (
        mapScene?.pickTerrain(clientX, clientY) ?? null
    );
    const pickRenderedContent = (
        clientX: number,
        clientY: number,
        terrainPick: TerrainPickResult,
    ): RenderedContentPick | null => (
        mapScene?.pickRenderedContent(clientX, clientY, terrainPick) ?? null
    );
    const setTerritoryStroke = (points: readonly NormalizedPoint[], color: string): void => {
        mapScene?.setTerritoryStroke(points, color);
    };
    const exportPng = (options: MapExportOptions): Promise<Blob> => {
        if (!mapScene) return Promise.reject(new Error('地图尚未准备完成'));
        return mapScene.exportPng(options);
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
        mapScene.setTerritoryOwnership(territoryOwnershipInput.value);
        mapScene.setTerritoryPreview(territoryPreviewInput.value);
        mapScene.setFacilities(facilityInput.value.facilities, facilityInput.value.selectedId);
        mapScene.setWorldPaths(pathInput.value.paths, pathInput.value.selectedId);
        mapScene.setAnnotations(annotationInput.value.annotations, annotationInput.value.selectedId);
        mapScene.setLayerVisibility(mapLayerVisibility.value);
        mapScene.setCountryLabelDensity(countryLabelDensity.value);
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
        pickRenderedContent,
        setTerritoryStroke,
        exportPng,
    };
}
