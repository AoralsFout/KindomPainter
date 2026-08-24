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
import { facilityPreset } from '@/domain/facilityAppearance';
import { DEFAULT_TEXT_ANNOTATION_SIZE } from '@/domain/annotation';
import {
    copyMapLayerVisibility,
    type MapContentLayerId,
} from '@/map/mapDisplay';
import type { CountryLabelDensity } from '@/territory/countryLabelPlacement';

// 编辑器瞬态状态：当前工具和尚未进入领域模型的显示选项。
export const useEditorStore = defineStore('editor', () => {
    const activeTool = ref<ToolId>('cursor');
    const rightPanelTab = ref<RightPanelTab>('inspector');
    const terrainMeshQuality = ref<TerrainMeshQuality>(DEFAULT_TERRAIN_MESH_QUALITY);
    const terrainPickDebugEnabled = ref(false);
    const leftPanelCollapsed = ref(false);
    const rightPanelCollapsed = ref(false);
    const mapLayerVisibility = reactive(copyMapLayerVisibility());
    const mapLegendVisible = ref(true);
    const countryLabelDensity = ref<CountryLabelDensity>('standard');
    const shortcutHelpOpen = ref(false);
    const onboardingOpen = ref(false);

    const defaultFacility = facilityPreset('city');
    const facility = reactive<FacilityBrushOptions>({ name: '', icon: defaultFacility.icon, color: defaultFacility.color, size: defaultFacility.size, notes: '' });
    const contentPlacementError = ref('');
    const contentPlacementStatus = ref('');
    const path = reactive<PathBrushOptions>({ name: '', kind: 'road', notes: '' });
    const arrow = reactive<ArrowBrushOptions>({
        kind: 'arrow',
        label: '',
        notes: '',
        textSize: String(DEFAULT_TEXT_ANNOTATION_SIZE),
        textPlacement: 'floating',
    });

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
    const setMapLayerVisible = (layer: MapContentLayerId, visible: boolean) => {
        mapLayerVisibility[layer] = visible;
    };
    const setMapLegendVisible = (visible: boolean) => { mapLegendVisible.value = visible; };
    const setCountryLabelDensity = (density: CountryLabelDensity) => { countryLabelDensity.value = density; };
    const setShortcutHelpOpen = (open: boolean) => { shortcutHelpOpen.value = open; };
    const setOnboardingOpen = (open: boolean) => { onboardingOpen.value = open; };

    return {
        activeTool,
        rightPanelTab,
        terrainMeshQuality,
        terrainPickDebugEnabled,
        leftPanelCollapsed,
        rightPanelCollapsed,
        mapLayerVisibility,
        mapLegendVisible,
        countryLabelDensity,
        shortcutHelpOpen,
        onboardingOpen,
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
        setMapLayerVisible,
        setMapLegendVisible,
        setCountryLabelDensity,
        setShortcutHelpOpen,
        setOnboardingOpen,
    };
});
