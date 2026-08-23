import { defineStore } from 'pinia';
import { reactive, ref } from 'vue';
import {
    DEFAULT_TERRAIN_MESH_QUALITY,
    type TerrainMeshQuality,
} from '@/terrain/quality';
import type {
    ArrowBrushOptions,
    FacilityBrushOptions,
    PathBrushOptions,
    RightPanelTab,
    ToolId,
} from '@/types/editor';

// 编辑器瞬态状态：当前工具和尚未进入领域模型的显示选项。
export const useEditorStore = defineStore('editor', () => {
    const activeTool = ref<ToolId>('cursor');
    const rightPanelTab = ref<RightPanelTab>('inspector');
    const terrainMeshQuality = ref<TerrainMeshQuality>(DEFAULT_TERRAIN_MESH_QUALITY);
    const terrainPickDebugEnabled = ref(false);
    const leftPanelCollapsed = ref(false);
    const rightPanelCollapsed = ref(false);

    const facility = reactive<FacilityBrushOptions>({ name: '', kind: 'city', notes: '' });
    const contentPlacementError = ref('');
    const contentPlacementStatus = ref('');
    const path = reactive<PathBrushOptions>({ color: '#4a7fe0', width: 3, style: 'solid' });
    const arrow = reactive<ArrowBrushOptions>({ color: '#e0533f', width: 3, headSize: 1.1 });

    const selectTool = (tool: ToolId) => {
        activeTool.value = tool;
        contentPlacementError.value = '';
        contentPlacementStatus.value = '';
    };

    const reportContentPlacement = (status: string, error = '') => {
        contentPlacementStatus.value = status;
        contentPlacementError.value = error;
    };

    const setTerrainMeshQuality = (quality: TerrainMeshQuality) => {
        terrainMeshQuality.value = quality;
    };

    const openRightPanelTab = (tab: RightPanelTab) => {
        rightPanelTab.value = tab;
    };

    const setTerrainPickDebugEnabled = (enabled: boolean) => {
        terrainPickDebugEnabled.value = enabled;
    };

    const toggleLeftPanel = () => { leftPanelCollapsed.value = !leftPanelCollapsed.value; };
    const toggleRightPanel = () => { rightPanelCollapsed.value = !rightPanelCollapsed.value; };

    return {
        activeTool,
        rightPanelTab,
        terrainMeshQuality,
        terrainPickDebugEnabled,
        leftPanelCollapsed,
        rightPanelCollapsed,
        facility,
        contentPlacementError,
        contentPlacementStatus,
        path,
        arrow,
        selectTool,
        reportContentPlacement,
        setTerrainMeshQuality,
        setTerrainPickDebugEnabled,
        openRightPanelTab,
        toggleLeftPanel,
        toggleRightPanel,
    };
});
