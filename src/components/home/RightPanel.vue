<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { TOOL_LIST, type RightPanelTab } from '@/types/editor';
import { useEditorStore } from '@/stores/editor';
import { useCountryCreationStore } from '@/stores/countryCreation';
import { useTerrainSettingsStore } from '@/stores/terrainSettings';
import { useProjectStore } from '@/stores/project';
import { useCountrySelectionStore } from '@/stores/countrySelection';
import { useTerritoryDerivedStore } from '@/stores/territoryDerived';
import type { TerrainMeshQuality } from '@/terrain/quality';
import {
    findCountryFoundationDate,
    summarizeCountryTerritories,
} from '@/territory/countrySummary';
import { useCountryNamesAtCursor } from '@/composables/useCountryNamesAtCursor';
import { useContentSelectionStore } from '@/stores/contentSelection';
import { replayWorldContent } from '@/domain/contentReplay';
import {
    FACILITY_PRESETS,
    FACILITY_PRESET_CATEGORIES,
    facilityPreset,
    resolveFacilityAppearance,
    type FacilityPreset,
} from '@/domain/facilityAppearance';
import { PATH_KIND_LABELS } from '@/domain/path';
import type { PathKind, TextAnnotationPlacement } from '@/domain/model';
import { DEFAULT_TEXT_ANNOTATION_SIZE } from '@/domain/annotation';
import type { RemovableWorldContentKind } from '@/domain/contentRemoval';
import { MAP_LAYER_OPTIONS } from '@/map/mapDisplay';
import type { CountryLabelDensity } from '@/territory/countryLabelPlacement';

const editorStore = useEditorStore();
const countryCreationStore = useCountryCreationStore();
const terrainSettings = useTerrainSettingsStore();
const projectStore = useProjectStore();
const countrySelectionStore = useCountrySelectionStore();
const contentSelectionStore = useContentSelectionStore();
const territoryDerivedStore = useTerritoryDerivedStore();
const {
    activeTool,
    rightPanelTab,
    terrainMeshQuality,
    contentPlacementError,
    contentPlacementStatus,
    mapLayerVisibility,
    mapLegendVisible,
    countryLabelDensity,
} = storeToRefs(editorStore);
const { phase: countryCreationPhase, pendingCountry } = storeToRefs(countryCreationStore);
const { selectedCountry } = storeToRefs(countrySelectionStore);
const { selectedFacilityId, selectedPathId, selectedAnnotationId } = storeToRefs(contentSelectionStore);
const { project, activeBranch, visibleEvents, currentDate, currentEventId } = storeToRefs(projectStore);
const { data: territoryDerivedData, status: territoryDerivedStatus } = storeToRefs(
    territoryDerivedStore,
);
const activeToolDef = computed(() => TOOL_LIST.find((tool) => tool.id === activeTool.value)!);
const seedInput = ref(terrainSettings.effectiveTerrain.seed);
const statusMessage = ref('');
const errorMessage = ref('');
const needsHistoryDecision = ref(false);
const countryNameDraft = ref('');
const countryNotesDraft = ref('');
const countryDetailsError = ref('');
const countryDetailsStatus = ref('');
const archiveConfirmationShown = ref(false);
const countryNames = useCountryNamesAtCursor();
const selectedCountryName = computed(() => {
    const country = selectedCountry.value;
    return country ? countryNames.value.get(country.id) ?? country.name : '';
});
const TERRAIN_PICK_DEBUG_AVAILABLE = import.meta.env.DEV;
const LABEL_DENSITY_OPTIONS: readonly Readonly<{ value: CountryLabelDensity; label: string; detail: string }>[] = Object.freeze([
    { value: 'low', label: '少', detail: '只保留主要国家' },
    { value: 'standard', label: '标准', detail: '面积优先并避免拥挤' },
    { value: 'high', label: '多', detail: '尽量显示小型国家' },
]);

const countryInspectorVisible = computed(() => (
    selectedCountry.value !== null
    && activeTool.value === 'cursor'
    && countryCreationPhase.value === 'idle'
));
const visibleContent = computed(() => replayWorldContent(
    visibleEvents.value,
    currentDate.value,
    currentEventId.value,
));
const selectedFacility = computed(() => visibleContent.value.facilities.find(
    (facility) => facility.id === selectedFacilityId.value,
) ?? null);
const facilityInspectorVisible = computed(() => (
    selectedFacility.value !== null
    && activeTool.value === 'cursor'
    && countryCreationPhase.value === 'idle'
));
const selectedPath = computed(() => visibleContent.value.paths.find(
    (path) => path.id === selectedPathId.value,
) ?? null);
const pathInspectorVisible = computed(() => (
    selectedPath.value !== null
    && activeTool.value === 'cursor'
    && countryCreationPhase.value === 'idle'
));
const selectedAnnotation = computed(() => visibleContent.value.annotations.find(
    (annotation) => annotation.id === selectedAnnotationId.value,
) ?? null);
const annotationInspectorVisible = computed(() => (
    selectedAnnotation.value !== null
    && activeTool.value === 'cursor'
    && countryCreationPhase.value === 'idle'
));
const annotationLabelDraft = ref('');
const annotationNotesDraft = ref('');
const annotationSizeDraft = ref(String(DEFAULT_TEXT_ANNOTATION_SIZE));
const annotationPlacementDraft = ref<TextAnnotationPlacement>('floating');
const annotationEditStatus = ref('');
const annotationEditError = ref('');
const facilitySizeDraft = ref(0.1);
const facilityEditStatus = ref('');
const facilityEditError = ref('');
const contentRemovalConfirmation = ref<RemovableWorldContentKind | null>(null);
const contentRemovalStatus = ref('');
const contentRemovalError = ref('');
const foundationDate = computed(() => {
    const country = selectedCountry.value;
    const branch = activeBranch.value;
    return country && branch
        ? findCountryFoundationDate(country.id, visibleEvents.value)
        : null;
});
const countryTerritorySummaries = computed(() => {
    const derivedData = territoryDerivedData.value;
    const branch = activeBranch.value;
    if (territoryDerivedStatus.value !== 'ready' || !derivedData || !branch) return null;
    return summarizeCountryTerritories(
        project.value.countries,
        visibleEvents.value,
        currentDate.value,
        derivedData.landMask.bits,
        currentEventId.value,
    );
});
const selectedCountrySummary = computed(() => (
    countryTerritorySummaries.value?.find(
        (summary) => summary.countryId === selectedCountry.value?.id,
    ) ?? null
));
const countryDetailsDirty = computed(() => {
    const country = selectedCountry.value;
    return country !== null && (
        countryNameDraft.value !== selectedCountryName.value
        || countryNotesDraft.value !== (country.notes ?? '')
    );
});
const countryStatusLabel = computed(() => {
    if (selectedCountry.value?.archived) return '已归档';
    if (territoryDerivedStatus.value !== 'ready') return '面积计算中';
    if (foundationDate.value && foundationDate.value.year > currentDate.value.year) return '尚未建立';
    if ((selectedCountrySummary.value?.totalCellCount ?? 0) > 0) return '拥有领土';
    return '当前无领土';
});

const TABS: { id: RightPanelTab; label: string }[] = [
    { id: 'inspector', label: '检查器' },
    { id: 'terrain', label: '地形' },
    { id: 'display', label: '显示' },
];
const PATH_KINDS = Object.entries(PATH_KIND_LABELS) as [PathKind, string][];
const selectedFacilityAppearance = computed(() => selectedFacility.value
    ? resolveFacilityAppearance(selectedFacility.value)
    : null);
const facilitySizeDirty = computed(() => selectedFacilityAppearance.value !== null
    && Math.abs(facilitySizeDraft.value - selectedFacilityAppearance.value.size) > 1e-6);
const selectedFacilityPreset = computed(() => selectedFacilityAppearance.value
    ? facilityPreset(selectedFacilityAppearance.value.icon)
    : null);

function presetsInCategory(category: FacilityPreset['category']): readonly FacilityPreset[] {
    return FACILITY_PRESETS.filter((preset) => preset.category === category);
}

function applyFacilityPreset(preset: FacilityPreset): void {
    editorStore.facility.icon = preset.icon;
    editorStore.facility.color = preset.color;
    editorStore.facility.size = preset.size;
    if (!editorStore.facility.name.trim()) editorStore.facility.name = preset.label;
}
const QUALITY_OPTIONS: { value: TerrainMeshQuality; label: string; detail: string }[] = [
    { value: 'verylow', label: '超低', detail: '160×112' },
    { value: 'low', label: '低', detail: '320×224' },
    { value: 'medium', label: '中', detail: '640×448' },
    { value: 'high', label: '高', detail: '960×672' },
    { value: 'veryhigh', label: '超高', detail: '1280×896' },
];

watch([selectedCountry, selectedCountryName], ([country, historicalName]) => {
    countryNameDraft.value = country ? historicalName : '';
    countryNotesDraft.value = country?.notes ?? '';
    countryDetailsError.value = '';
    countryDetailsStatus.value = '';
    archiveConfirmationShown.value = false;
}, { immediate: true, flush: 'sync' });

watch([selectedAnnotationId, currentDate, currentEventId], () => {
    const annotation = selectedAnnotation.value;
    annotationLabelDraft.value = annotation?.kind === 'text' ? annotation.text : annotation?.name ?? '';
    annotationNotesDraft.value = annotation?.notes ?? '';
    annotationSizeDraft.value = String(annotation?.kind === 'text' ? annotation.size ?? 1 : DEFAULT_TEXT_ANNOTATION_SIZE);
    annotationPlacementDraft.value = annotation?.kind === 'text' ? annotation.placement ?? 'floating' : 'floating';
    annotationEditStatus.value = '';
    annotationEditError.value = '';
}, { immediate: true });

watch([selectedFacilityId, currentDate, currentEventId], () => {
    facilitySizeDraft.value = selectedFacilityAppearance.value?.size ?? 0.1;
    facilityEditStatus.value = '';
    facilityEditError.value = '';
}, { immediate: true });

watch([selectedFacilityId, selectedPathId, selectedAnnotationId, currentDate, currentEventId], () => {
    contentRemovalConfirmation.value = null;
    contentRemovalStatus.value = '';
    contentRemovalError.value = '';
});

watch([selectedFacility, selectedPath, selectedAnnotation], (content) => {
    if (!content.some((item) => item !== null)) return;
    contentRemovalConfirmation.value = null;
    contentRemovalStatus.value = '';
    contentRemovalError.value = '';
});

function saveFacilitySize(): void {
    const facility = selectedFacility.value;
    const appearance = selectedFacilityAppearance.value;
    if (!facility || !appearance) return;
    try {
        projectStore.commitFacility({
            facilityId: facility.id,
            name: facility.name,
            position: facility.position,
            icon: appearance.icon,
            color: appearance.color,
            size: facilitySizeDraft.value,
            notes: facility.notes,
        });
        facilityEditError.value = '';
        facilityEditStatus.value = '设施大小已写入当前年份';
    } catch (error) {
        facilityEditStatus.value = '';
        facilityEditError.value = error instanceof Error ? error.message : '设施大小无法保存';
    }
}

function saveAnnotation(): void {
    const annotation = selectedAnnotation.value;
    if (!annotation) return;
    try {
        projectStore.commitWorldAnnotation({
            annotationId: annotation.id,
            annotation: annotation.kind === 'text'
                ? {
                    ...annotation,
                    text: annotationLabelDraft.value,
                    size: Number(annotationSizeDraft.value),
                    placement: annotationPlacementDraft.value,
                    notes: annotationNotesDraft.value,
                }
                : { ...annotation, name: annotationLabelDraft.value, notes: annotationNotesDraft.value },
        });
        annotationEditError.value = '';
        annotationEditStatus.value = '标注修改已写入当前年份';
    } catch (error) {
        annotationEditStatus.value = '';
        annotationEditError.value = error instanceof Error ? error.message : '标注无法保存';
    }
}

function requestContentRemoval(kind: RemovableWorldContentKind): void {
    contentRemovalConfirmation.value = kind;
    contentRemovalStatus.value = '';
    contentRemovalError.value = '';
}

function removeSelectedContent(kind: RemovableWorldContentKind): void {
    const entityId = kind === 'facility'
        ? selectedFacility.value?.id
        : kind === 'path'
            ? selectedPath.value?.id
            : selectedAnnotation.value?.id;
    if (!entityId) return;
    try {
        const event = projectStore.commitContentRemoval({ kind, entityId });
        contentRemovalConfirmation.value = null;
        contentRemovalError.value = '';
        contentRemovalStatus.value = `${event.title}；此前年份仍可回放`;
    } catch (error) {
        contentRemovalStatus.value = '';
        contentRemovalError.value = error instanceof Error ? error.message : '内容无法删除';
    }
}

function saveCountryDetails(): void {
    const country = selectedCountry.value;
    if (!country) return;
    try {
        const renameEvent = projectStore.replaceCountryDetails(country.id, {
            name: countryNameDraft.value,
            notes: countryNotesDraft.value,
        });
        countryDetailsError.value = '';
        countryDetailsStatus.value = renameEvent
            ? `国家资料已保存，并记录为 ${renameEvent.at.year} 年更名事件`
            : '国家资料已保存';
    } catch (error) {
        countryDetailsStatus.value = '';
        countryDetailsError.value = error instanceof Error ? error.message : '国家资料无法保存';
    }
}

function clearCountryDetailsFeedback(): void {
    countryDetailsError.value = '';
    countryDetailsStatus.value = '';
}

function archiveSelectedCountry(): void {
    const country = selectedCountry.value;
    if (!country) return;
    try {
        projectStore.setCountryArchiveStatus(country.id, true);
        archiveConfirmationShown.value = false;
        countryDetailsError.value = '';
        countryDetailsStatus.value = '国家已归档；领土和历史保持不变';
    } catch (error) {
        countryDetailsStatus.value = '';
        countryDetailsError.value = error instanceof Error ? error.message : '国家无法归档';
    }
}

function restoreSelectedCountry(): void {
    const country = selectedCountry.value;
    if (!country) return;
    try {
        projectStore.setCountryArchiveStatus(country.id, false);
        countryDetailsError.value = '';
        countryDetailsStatus.value = '国家已恢复到活跃列表';
    } catch (error) {
        countryDetailsStatus.value = '';
        countryDetailsError.value = error instanceof Error ? error.message : '国家无法恢复';
    }
}

function ensurePreview(): void {
    if (!terrainSettings.isPreviewing) terrainSettings.beginPreview();
}

function openTab(tab: RightPanelTab): void {
    editorStore.openRightPanelTab(tab);
    if (tab === 'terrain') ensurePreview();
}

watch(rightPanelTab, (tab) => {
    if (tab === 'terrain') ensurePreview();
});

watch(
    () => terrainSettings.effectiveTerrain.seed,
    (seed) => {
        seedInput.value = seed;
    },
    { immediate: true },
);

function updateTerrainNumber(
    key: 'seaLevel' | 'noiseScale' | 'mountainScale' | 'mountainMaskRange',
    value: number,
): void {
    ensurePreview();
    errorMessage.value = '';
    statusMessage.value = '';
    terrainSettings.updateDraft({
        ...terrainSettings.effectiveTerrain,
        [key]: value,
    });
}

const seaLevel = computed({
    get: () => terrainSettings.effectiveTerrain.seaLevel,
    set: (value: number) => updateTerrainNumber('seaLevel', value),
});
const noiseScale = computed({
    get: () => terrainSettings.effectiveTerrain.noiseScale,
    set: (value: number) => updateTerrainNumber('noiseScale', value),
});
const mountainScale = computed({
    get: () => terrainSettings.effectiveTerrain.mountainScale,
    set: (value: number) => updateTerrainNumber('mountainScale', value),
});
const mountainMaskRange = computed({
    get: () => terrainSettings.effectiveTerrain.mountainMaskRange,
    set: (value: number) => updateTerrainNumber('mountainMaskRange', value),
});

function previewSeed(): void {
    const seed = seedInput.value.trim();
    if (!seed) {
        errorMessage.value = '种子不能为空';
        statusMessage.value = '';
        return;
    }
    ensurePreview();
    terrainSettings.updateDraft({ ...terrainSettings.effectiveTerrain, seed });
    seedInput.value = seed;
    errorMessage.value = '';
    statusMessage.value = '种子预览已更新';
}

function randomizeSeed(): void {
    seedInput.value = String(Math.floor(Math.random() * 1_000_000_000));
    previewSeed();
}

async function copySeed(): Promise<void> {
    try {
        if (!navigator.clipboard) throw new Error('clipboard unavailable');
        await navigator.clipboard.writeText(seedInput.value.trim());
        errorMessage.value = '';
        statusMessage.value = '种子已复制';
    } catch {
        statusMessage.value = '';
        errorMessage.value = '无法访问剪贴板，请手动复制';
    }
}

function applyPreview(): void {
    const result = terrainSettings.applyPreview();
    if (result.status === 'requires-history-decision') {
        needsHistoryDecision.value = true;
        statusMessage.value = '';
        return;
    }
    needsHistoryDecision.value = false;
    statusMessage.value = '地形设置已应用';
}

function discardPreview(): void {
    terrainSettings.discardPreview();
    seedInput.value = terrainSettings.effectiveTerrain.seed;
    needsHistoryDecision.value = false;
    errorMessage.value = '';
    statusMessage.value = '已放弃地形预览';
}

function createNewWorldFromPreview(): void {
    terrainSettings.applyPreviewToNewWorld();
    needsHistoryDecision.value = false;
    statusMessage.value = '已从预览创建新世界';
}

function retainHistoryAndApply(): void {
    terrainSettings.applyPreviewWithHistoryReprojection();
    needsHistoryDecision.value = false;
    statusMessage.value = '已保留历史并应用地形；旧领土可能落入水域';
}
</script>

<template>
    <aside class="right-panel panel">
        <nav class="panel-tabs" aria-label="右侧面板" role="tablist">
            <button v-for="tab in TABS" :key="tab.id" type="button" role="tab" :aria-selected="rightPanelTab === tab.id" :class="{ active: rightPanelTab === tab.id }"
                @click="openTab(tab.id)">
                {{ tab.label }}
            </button>
        </nav>

        <template v-if="rightPanelTab === 'inspector'">
            <header class="panel-header">
                <h2>{{ annotationInspectorVisible ? '标注检查器' : pathInspectorVisible ? '路径检查器' : facilityInspectorVisible ? '设施检查器' : countryInspectorVisible ? '国家检查器' : '工具设置' }}</h2>
                <span
                    v-if="countryInspectorVisible"
                    class="country-inspector-color"
                    :style="{ backgroundColor: selectedCountry?.color }"
                    aria-hidden="true"
                ></span>
                <span v-else-if="annotationInspectorVisible" class="tool-name">
                    {{ selectedAnnotation?.kind === 'text' ? '文字' : '箭头' }}
                </span>
                <span v-else-if="pathInspectorVisible" class="tool-name">
                    {{ selectedPath ? PATH_KIND_LABELS[selectedPath.kind] : '' }}
                </span>
                <span v-else-if="facilityInspectorVisible" class="tool-name">
                    设施
                </span>
                <span v-else class="tool-name">{{ activeToolDef.label }}</span>
            </header>

            <section v-if="annotationInspectorVisible && selectedAnnotation" class="facility-inspector">
                <div class="facility-identity">
                    <span class="annotation-marker" aria-hidden="true">{{ selectedAnnotation.kind === 'text' ? '文' : '➜' }}</span>
                    <div>
                        <strong>{{ selectedAnnotation.kind === 'text' ? selectedAnnotation.text : selectedAnnotation.name || '未命名箭头' }}</strong>
                        <small>{{ selectedAnnotation.kind === 'text' ? '叙事文字' : `${selectedAnnotation.points.length} 点叙事箭头` }}</small>
                    </div>
                </div>
                <form class="country-details-form" @submit.prevent="saveAnnotation">
                    <label class="stacked-field">
                        <span>{{ selectedAnnotation.kind === 'text' ? '文字内容' : '箭头名称' }}</span>
                        <input v-model="annotationLabelDraft" type="text" maxlength="120" aria-label="标注内容" />
                    </label>
                    <label class="stacked-field">
                        <span>备注</span>
                        <textarea v-model="annotationNotesDraft" rows="4" aria-label="标注检查器备注"></textarea>
                    </label>
                    <template v-if="selectedAnnotation.kind === 'text'">
                        <label class="stacked-field">
                            <span>文字大小（倍率）</span>
                            <input v-model="annotationSizeDraft" type="text" inputmode="decimal" aria-label="检查器文字大小" autocomplete="off" />
                            <small>可输入任意大于 0 的数值</small>
                        </label>
                        <div class="stacked-field">
                            <span>文字布局</span>
                            <div class="segmented annotation-kind" aria-label="检查器文字布局">
                                <button type="button" class="seg-btn" :class="{ active: annotationPlacementDraft === 'floating' }" @click="annotationPlacementDraft = 'floating'">悬浮</button>
                                <button type="button" class="seg-btn" :class="{ active: annotationPlacementDraft === 'ground' }" @click="annotationPlacementDraft = 'ground'">贴地</button>
                            </div>
                        </div>
                    </template>
                    <p v-if="annotationEditError" class="message error" role="alert">{{ annotationEditError }}</p>
                    <p v-if="annotationEditStatus" class="message success" role="status">{{ annotationEditStatus }}</p>
                    <button class="primary-btn" type="submit">保存为当前年份事件</button>
                </form>
                <section class="archive-actions">
                    <div v-if="contentRemovalConfirmation === 'annotation'" class="archive-confirmation" role="alert">
                        <strong>从 {{ currentDate.year }} 年起删除这个标注？</strong>
                        <p>删除会写入当前世界线；更早年份、其他分支和原始事件保持不变。</p>
                        <div class="button-row">
                            <button class="danger-btn" type="button" @click="removeSelectedContent('annotation')">确认删除</button>
                            <button class="ghost-btn" type="button" @click="contentRemovalConfirmation = null">取消</button>
                        </div>
                    </div>
                    <button v-else class="ghost-btn archive-trigger" type="button" @click="requestContentRemoval('annotation')">删除标注…</button>
                    <p v-if="contentRemovalError" class="message error" role="alert">{{ contentRemovalError }}</p>
                </section>
            </section>

            <section v-else-if="pathInspectorVisible && selectedPath" class="facility-inspector">
                <div class="facility-identity">
                    <span class="path-marker" aria-hidden="true">╱</span>
                    <div>
                        <strong>{{ selectedPath.name || '未命名路径' }}</strong>
                        <small>{{ PATH_KIND_LABELS[selectedPath.kind] }} · {{ selectedPath.points.length }} 个落点</small>
                    </div>
                </div>
                <section class="facility-notes">
                    <span>备注</span>
                    <p>{{ selectedPath.notes || '暂无备注' }}</p>
                </section>
                <section class="archive-actions">
                    <div v-if="contentRemovalConfirmation === 'path'" class="archive-confirmation" role="alert">
                        <strong>从 {{ currentDate.year }} 年起删除这条路径？</strong>
                        <p>删除会写入当前世界线；更早年份、其他分支和原始事件保持不变。</p>
                        <div class="button-row">
                            <button class="danger-btn" type="button" @click="removeSelectedContent('path')">确认删除</button>
                            <button class="ghost-btn" type="button" @click="contentRemovalConfirmation = null">取消</button>
                        </div>
                    </div>
                    <button v-else class="ghost-btn archive-trigger" type="button" @click="requestContentRemoval('path')">删除路径…</button>
                    <p v-if="contentRemovalError" class="message error" role="alert">{{ contentRemovalError }}</p>
                </section>
            </section>

            <section v-else-if="facilityInspectorVisible && selectedFacility" class="facility-inspector">
                <div class="facility-identity">
                    <span
                        class="facility-marker"
                        :style="{
                            backgroundColor: selectedFacilityAppearance?.color,
                            fontSize: `${0.72 * (selectedFacilityAppearance?.size ?? 1)}vw`,
                        }"
                        aria-hidden="true"
                    >{{ selectedFacilityPreset?.glyph }}</span>
                    <div>
                        <strong>{{ selectedFacility.name }}</strong>
                        <small>{{ selectedFacilityPreset?.label }}图标 · {{ selectedFacilityAppearance?.size.toFixed(1) }}× · {{ currentDate.year }} 年可见</small>
                    </div>
                </div>
                <div class="country-meta-grid">
                    <div class="country-meta-card">
                        <span>横向坐标</span>
                        <strong>{{ selectedFacility.position.u.toFixed(3) }}</strong>
                    </div>
                    <div class="country-meta-card">
                        <span>纵向坐标</span>
                        <strong>{{ selectedFacility.position.v.toFixed(3) }}</strong>
                    </div>
                </div>
                <section class="facility-notes">
                    <span>备注</span>
                    <p>{{ selectedFacility.notes || '暂无备注' }}</p>
                </section>
                <form class="country-details-form" @submit.prevent="saveFacilitySize">
                    <label class="stacked-field">
                        <span>图标大小（倍率）</span>
                        <input v-model.number="facilitySizeDraft" type="number" step="any" inputmode="decimal" aria-label="检查器设施大小" />
                        <small>可输入任意大于 0 的数值</small>
                    </label>
                    <p v-if="facilityEditError" class="message error" role="alert">{{ facilityEditError }}</p>
                    <p v-if="facilityEditStatus" class="message success" role="status">{{ facilityEditStatus }}</p>
                    <button class="primary-btn" type="submit" :disabled="!facilitySizeDirty">保存为当前年份事件</button>
                </form>
                <section class="archive-actions">
                    <div v-if="contentRemovalConfirmation === 'facility'" class="archive-confirmation" role="alert">
                        <strong>从 {{ currentDate.year }} 年起删除这个设施？</strong>
                        <p>删除会写入当前世界线；更早年份、其他分支和原始事件保持不变。</p>
                        <div class="button-row">
                            <button class="danger-btn" type="button" @click="removeSelectedContent('facility')">确认删除</button>
                            <button class="ghost-btn" type="button" @click="contentRemovalConfirmation = null">取消</button>
                        </div>
                    </div>
                    <button v-else class="ghost-btn archive-trigger" type="button" @click="requestContentRemoval('facility')">删除设施…</button>
                    <p v-if="contentRemovalError" class="message error" role="alert">{{ contentRemovalError }}</p>
                </section>
            </section>

            <section v-else-if="countryInspectorVisible && selectedCountry" class="country-inspector">
                <div class="country-identity">
                    <span
                        class="country-color-swatch"
                        :style="{ backgroundColor: selectedCountry.color }"
                        aria-hidden="true"
                    ></span>
                    <div>
                        <strong>{{ selectedCountryName }}</strong>
                        <small>{{ countryStatusLabel }} · {{ currentDate.year }} 年</small>
                    </div>
                </div>

                <div class="country-meta-grid">
                    <div class="country-meta-card">
                        <span>建立时间</span>
                        <strong>{{ foundationDate ? `${foundationDate.year} 年` : '未找到建国事件' }}</strong>
                    </div>
                    <div class="country-meta-card">
                        <span>当前总面积</span>
                        <strong v-if="selectedCountrySummary">
                            {{ selectedCountrySummary.totalCellCount.toLocaleString() }} 格
                        </strong>
                        <strong v-else>计算中</strong>
                    </div>
                </div>

                <section class="territory-breakdown">
                    <div>
                        <span>陆地</span>
                        <strong>{{ selectedCountrySummary?.landCellCount.toLocaleString() ?? '—' }} 格</strong>
                    </div>
                    <div>
                        <span>水域</span>
                        <strong>{{ selectedCountrySummary?.waterCellCount.toLocaleString() ?? '—' }} 格</strong>
                    </div>
                    <p>面积按当前世界线与年份的固定领土格网统计。</p>
                </section>

                <form class="country-details-form" @submit.prevent="saveCountryDetails">
                    <label class="stacked-field">
                        <span>国家名称</span>
                        <input
                            v-model="countryNameDraft"
                            type="text"
                            maxlength="40"
                            autocomplete="off"
                            aria-label="国家名称"
                            @input="clearCountryDetailsFeedback"
                        />
                    </label>
                    <label class="stacked-field">
                        <span>备注</span>
                        <textarea
                            v-model="countryNotesDraft"
                            rows="5"
                            placeholder="记录文化、政体或创作灵感"
                            aria-label="国家备注"
                            @input="clearCountryDetailsFeedback"
                        ></textarea>
                    </label>
                    <p v-if="countryDetailsError" class="message error" role="alert">
                        {{ countryDetailsError }}
                    </p>
                    <p v-if="countryDetailsStatus" class="message success" role="status">
                        {{ countryDetailsStatus }}
                    </p>
                    <button class="primary-btn" type="submit" :disabled="!countryDetailsDirty">
                        保存国家资料
                    </button>
                </form>

                <section class="archive-actions">
                    <template v-if="selectedCountry.archived">
                        <p>该国家仅从活跃目录移出；地图领土与全部历史事件仍然保留。</p>
                        <button class="ghost-btn" type="button" @click="restoreSelectedCountry">
                            恢复到活跃列表
                        </button>
                    </template>
                    <template v-else-if="archiveConfirmationShown">
                        <div class="archive-confirmation" role="alert">
                            <strong>归档“{{ selectedCountryName }}”？</strong>
                            <p>归档是可恢复的目录操作，不会删除国家、领土或历史事件。</p>
                            <div class="button-row">
                                <button class="danger-btn" type="button" @click="archiveSelectedCountry">
                                    确认归档
                                </button>
                                <button
                                    class="ghost-btn"
                                    type="button"
                                    @click="archiveConfirmationShown = false"
                                >
                                    取消
                                </button>
                            </div>
                        </div>
                    </template>
                    <button
                        v-else
                        class="ghost-btn archive-trigger"
                        type="button"
                        @click="archiveConfirmationShown = true"
                    >
                        归档国家…
                    </button>
                </section>
            </section>

            <div v-else-if="activeTool === 'cursor'" class="empty-tip">
                <p class="tip-main">{{ activeToolDef.hint }}</p>
                <p class="tip-sub">点击地图上的设施、路径、标注或国家可查看资料</p>
                <p v-if="contentRemovalStatus" class="message success" role="status">{{ contentRemovalStatus }}</p>
                <p v-if="contentRemovalError" class="message error" role="alert">{{ contentRemovalError }}</p>
            </div>

            <template v-else>
                <p class="tool-hint">
                    <template
                        v-if="activeTool === 'country'
                            && (countryCreationPhase === 'drawing' || countryCreationPhase === 'preview')"
                    >
                        {{ countryCreationPhase === 'preview'
                            ? `检查“${pendingCountry?.name}”的领土预览`
                            : `为“${pendingCountry?.name}”圈定初始领土` }}
                    </template>
                    <template v-else>{{ activeToolDef.hint }}</template>
                </p>

                <section v-if="activeTool === 'country'" class="prop-group">
                    <div
                        v-if="countryCreationPhase === 'drawing' || countryCreationPhase === 'preview'"
                        class="rule-card"
                    >
                        <strong>新国家闭合圈选</strong>
                        <p>在同一片无主陆地或水域内部画出闭环；首尾接近时会自动闭合。</p>
                        <p>轨迹可以经过无主水域，但不能穿过已有国家；建国区域至少需要一格陆地。完成后会先显示预览，不会立即写入历史。</p>
                    </div>
                    <div v-else class="rule-card">
                        <strong>连通区域覆盖</strong>
                        <p>先创建或选择国家，再从同一连通领土内起笔并回到该区域。</p>
                        <p>国家代表色由系统自动分配；完成画线后会先预览，不会立即修改历史。</p>
                    </div>
                </section>

                <section v-else-if="activeTool === 'facility'" class="prop-group">
                    <label class="stacked-field">
                        <span>设施名称</span>
                        <input
                            v-model="editorStore.facility.name"
                            type="text"
                            maxlength="80"
                            autocomplete="off"
                            aria-label="设施名称"
                        />
                    </label>
                    <label class="prop-row">
                        <span class="prop-label">自定义颜色</span>
                        <input v-model="editorStore.facility.color" type="color" class="color-input" aria-label="设施颜色" />
                        <span class="prop-value">{{ editorStore.facility.color }}</span>
                    </label>
                    <label class="stacked-field">
                        <span>图标大小（倍率）</span>
                        <input v-model.number="editorStore.facility.size" type="number" step="any" inputmode="decimal" aria-label="设施大小" />
                        <small>可输入任意大于 0 的数值</small>
                    </label>
                    <section class="facility-presets" aria-label="设施图标与预设">
                        <div v-for="category in FACILITY_PRESET_CATEGORIES" :key="category" class="facility-preset-group">
                            <strong>{{ category }}</strong>
                            <div class="facility-preset-grid">
                                <button
                                    v-for="preset in presetsInCategory(category)"
                                    :key="preset.id"
                                    type="button"
                                    class="facility-preset"
                                    :class="{ active: editorStore.facility.icon === preset.icon }"
                                    :aria-label="`设施预设：${preset.label}`"
                                    :title="preset.label"
                                    @click="applyFacilityPreset(preset)"
                                >
                                    <span :style="{ backgroundColor: preset.color }">{{ preset.glyph }}</span>
                                    <small>{{ preset.label }}</small>
                                </button>
                            </div>
                        </div>
                    </section>
                    <label class="stacked-field">
                        <span>备注</span>
                        <textarea
                            v-model="editorStore.facility.notes"
                            rows="4"
                            maxlength="400"
                            aria-label="设施备注"
                            placeholder="记录城市职能、遗迹传闻或防御价值"
                        ></textarea>
                    </label>
                    <div class="rule-card">
                        <strong>地表放置</strong>
                        <p>填写名称后，在地图地表左键单击放置；设施会写入当前世界线与年份。</p>
                    </div>
                    <p v-if="contentPlacementError" class="message error" role="alert">
                        {{ contentPlacementError }}
                    </p>
                    <p v-if="contentPlacementStatus" class="message success" role="status">
                        {{ contentPlacementStatus }}
                    </p>
                </section>

                <section v-else-if="activeTool === 'path'" class="prop-group">
                    <label class="stacked-field">
                        <span>路径名称（可选）</span>
                        <input v-model="editorStore.path.name" type="text" maxlength="80" aria-label="路径名称" />
                    </label>
                    <label class="stacked-field">
                        <span>路径类型</span>
                        <select v-model="editorStore.path.kind" aria-label="路径类型">
                            <option v-for="[kind, label] in PATH_KINDS" :key="kind" :value="kind">{{ label }}</option>
                        </select>
                    </label>
                    <label class="stacked-field">
                        <span>备注</span>
                        <textarea v-model="editorStore.path.notes" rows="4" maxlength="400" aria-label="路径备注"></textarea>
                    </label>
                    <div class="rule-card">
                        <strong>连续落点</strong>
                        <p>在地表依次左键添加落点，按 Enter 或双击完成；按 Esc 取消当前草稿。</p>
                    </div>
                    <p v-if="contentPlacementError" class="message error" role="alert">{{ contentPlacementError }}</p>
                    <p v-if="contentPlacementStatus" class="message success" role="status">{{ contentPlacementStatus }}</p>
                </section>

                <section v-else-if="activeTool === 'arrow'" class="prop-group">
                    <div class="segmented annotation-kind">
                        <button type="button" class="seg-btn" :class="{ active: editorStore.arrow.kind === 'arrow' }" @click="editorStore.arrow.kind = 'arrow'">箭头</button>
                        <button type="button" class="seg-btn" :class="{ active: editorStore.arrow.kind === 'text' }" @click="editorStore.arrow.kind = 'text'">文字</button>
                    </div>
                    <label class="stacked-field">
                        <span>{{ editorStore.arrow.kind === 'text' ? '文字内容' : '箭头名称（可选）' }}</span>
                        <input v-model="editorStore.arrow.label" type="text" maxlength="120" aria-label="标注文字" />
                    </label>
                    <label class="stacked-field">
                        <span>备注</span>
                        <textarea v-model="editorStore.arrow.notes" rows="4" maxlength="400" aria-label="标注备注"></textarea>
                    </label>
                    <template v-if="editorStore.arrow.kind === 'text'">
                        <label class="stacked-field">
                            <span>文字大小（倍率）</span>
                            <input v-model="editorStore.arrow.textSize" type="text" inputmode="decimal" aria-label="文字大小" autocomplete="off" />
                            <small>可输入任意大于 0 的数值</small>
                        </label>
                        <div class="stacked-field">
                            <span>文字布局</span>
                            <div class="segmented annotation-kind" aria-label="文字布局">
                                <button type="button" class="seg-btn" :class="{ active: editorStore.arrow.textPlacement === 'floating' }" @click="editorStore.arrow.textPlacement = 'floating'">悬浮</button>
                                <button type="button" class="seg-btn" :class="{ active: editorStore.arrow.textPlacement === 'ground' }" @click="editorStore.arrow.textPlacement = 'ground'">贴地</button>
                            </div>
                        </div>
                    </template>
                    <div class="rule-card">
                        <strong>只表达叙事</strong>
                        <p v-if="editorStore.arrow.kind === 'arrow'">依次单击起点和终点创建箭头；它不会触发移动或游戏指令。</p>
                        <p v-else>填写文字后单击地表放置；它不会改变国家或领土。</p>
                    </div>
                    <p v-if="contentPlacementError" class="message error" role="alert">{{ contentPlacementError }}</p>
                    <p v-if="contentPlacementStatus" class="message success" role="status">{{ contentPlacementStatus }}</p>
                </section>
            </template>
        </template>

        <template v-else-if="rightPanelTab === 'terrain'">
            <header class="panel-header">
                <h2>地形设置</h2>
                <span v-if="terrainSettings.hasChanges" class="preview-label">未应用</span>
            </header>

            <form class="settings-section" @submit.prevent="previewSeed">
                <h3>世界种子</h3>
                <label class="stacked-field">
                    <span>种子文本</span>
                    <input v-model="seedInput" type="text" aria-label="种子文本" autocomplete="off" />
                </label>
                <div class="button-row">
                    <button class="primary-btn" type="submit">预览种子</button>
                    <button class="ghost-btn" type="button" @click="randomizeSeed">随机</button>
                    <button class="ghost-btn" type="button" @click="copySeed">复制</button>
                </div>
            </form>

            <section class="settings-section">
                <h3>生成参数</h3>
                <label class="slider-field">
                    <span>海平面</span>
                    <input v-model.number="seaLevel" type="range" min="0.05" max="0.8" step="0.01" />
                    <output>{{ seaLevel.toFixed(2) }}</output>
                </label>
                <label class="slider-field">
                    <span>地貌尺度</span>
                    <input v-model.number="noiseScale" type="range" min="0.001" max="0.02" step="0.001" />
                    <output>{{ noiseScale.toFixed(3) }}</output>
                </label>
                <label class="slider-field">
                    <span>山脉密度</span>
                    <input v-model.number="mountainScale" type="range" min="1" max="10" step="0.25" />
                    <output>{{ mountainScale.toFixed(2) }}</output>
                </label>
                <label class="slider-field">
                    <span>海岸过渡</span>
                    <input v-model.number="mountainMaskRange" type="range" min="0.05" max="0.5" step="0.01" />
                    <output>{{ mountainMaskRange.toFixed(2) }}</output>
                </label>
            </section>

            <p class="message warning">参数预览会自动使用超低精度；应用或放弃后恢复“显示”中的精度设置</p>
            <p v-if="errorMessage" class="message error" role="alert">{{ errorMessage }}</p>
            <p v-if="statusMessage" class="message success" role="status">{{ statusMessage }}</p>

            <div v-if="needsHistoryDecision" class="history-warning" role="alert">
                <strong>这个世界已有创作内容</strong>
                <p>改变海岸可能让旧领土落入水域。推荐创建新世界；保留历史需要明确接受重新投影风险。</p>
                <button class="primary-btn" type="button" @click="createNewWorldFromPreview">
                    创建新世界并应用
                </button>
                <button class="danger-btn" type="button" @click="retainHistoryAndApply">
                    保留历史并重新投影
                </button>
            </div>

            <div class="apply-row">
                <button class="primary-btn" type="button" :disabled="!terrainSettings.hasChanges" @click="applyPreview">
                    应用预览
                </button>
                <button class="ghost-btn" type="button" @click="discardPreview">放弃预览</button>
            </div>
        </template>

        <template v-else>
            <header class="panel-header">
                <h2>显示设置</h2>
            </header>
            <section class="settings-section">
                <h3>地图图层</h3>
                <p class="setting-note">隐藏的内容不会被地图点击选中；PNG“当前显示”会沿用这里的状态。</p>
                <label v-for="layer in MAP_LAYER_OPTIONS" :key="layer.id" class="display-toggle">
                    <input
                        type="checkbox"
                        :checked="mapLayerVisibility[layer.id]"
                        @change="editorStore.setMapLayerVisible(layer.id, ($event.target as HTMLInputElement).checked)"
                    />
                    <span><strong>{{ layer.label }}</strong><small>{{ layer.detail }}</small></span>
                </label>
                <label class="display-toggle">
                    <input
                        type="checkbox"
                        :checked="mapLegendVisible"
                        @change="editorStore.setMapLegendVisible(($event.target as HTMLInputElement).checked)"
                    />
                    <span><strong>地图图例</strong><small>在地图右下角解释当前可见内容</small></span>
                </label>
                <div class="stacked-field">
                    <span>国家标签密度</span>
                    <div class="segmented" aria-label="国家标签密度">
                        <button
                            v-for="option in LABEL_DENSITY_OPTIONS"
                            :key="option.value"
                            type="button"
                            class="seg-btn"
                            :class="{ active: countryLabelDensity === option.value }"
                            :title="option.detail"
                            @click="editorStore.setCountryLabelDensity(option.value)"
                        >{{ option.label }}</button>
                    </div>
                    <small>{{ LABEL_DENSITY_OPTIONS.find((option) => option.value === countryLabelDensity)?.detail }}</small>
                </div>
            </section>
            <section class="settings-section">
                <h3>地形模型精度</h3>
                <p class="setting-note">只影响本机显示和性能，不改变领土格网或历史。</p>
                <button v-for="quality in QUALITY_OPTIONS" :key="quality.value" type="button" class="quality-option"
                    :class="{ active: terrainMeshQuality === quality.value }"
                    @click="editorStore.setTerrainMeshQuality(quality.value)">
                    <span>{{ quality.label }}</span>
                    <small>{{ quality.detail }}</small>
                </button>
                <div class="precision-note">
                    领土格网固定为 1024×716，不随这里的选项变化。
                </div>
                <label v-if="TERRAIN_PICK_DEBUG_AVAILABLE" class="debug-toggle">
                    <input v-model="editorStore.terrainPickDebugEnabled" type="checkbox" />
                    <span>
                        <strong>地形拾取调试</strong>
                        <small>显示指针落点及实时 u、v、y；仅开发环境可用</small>
                    </span>
                </label>
            </section>
        </template>
    </aside>
</template>

<style scoped>
.right-panel {
    display: flex;
    flex-direction: column;
    gap: 0.8vw;
    padding: 0.8vw 1vw 1vw;
    overflow-y: auto;
    border-radius: 0.6vw 0 0 0.6vw;
}

.panel-tabs {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.25vw;
}

.panel-tabs button {
    padding: 0.38vw 0.2vw;
    border: 1px solid transparent;
    border-radius: 0.4vw;
    background: transparent;
    color: #6b7280;
    font-size: 0.68vw;
    cursor: pointer;
}

.panel-tabs button.active {
    color: #244f9d;
    border-color: rgba(63, 111, 216, 0.22);
    background: rgba(63, 111, 216, 0.09);
}

.tool-name,
.preview-label {
    font-size: 0.68vw;
    color: #3f6fd8;
    background: rgba(63, 111, 216, 0.1);
    padding: 0.15vw 0.5vw;
    border-radius: 0.3vw;
}

.country-inspector-color,
.country-color-swatch {
    border-radius: 50%;
    box-shadow: inset 0 0 0 1px rgb(0 0 0 / 18%);
}

.country-inspector-color {
    width: 0.8vw;
    height: 0.8vw;
}

.country-inspector {
    display: flex;
    flex-direction: column;
    gap: 0.75vw;
}

.facility-inspector {
    display: flex;
    flex-direction: column;
    gap: 0.75vw;
}

.facility-identity {
    display: flex;
    gap: 0.65vw;
    align-items: center;
}

.facility-identity>div {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 0.12vw;
}

.facility-identity strong {
    color: #1f2937;
    font-size: 0.9vw;
}

.facility-identity small {
    color: #6b7280;
    font-size: 0.64vw;
}

.facility-marker {
    display: grid;
    width: 1.7vw;
    height: 1.7vw;
    flex: none;
    place-items: center;
    border: 2px solid rgb(255 255 255 / 88%);
    border-radius: 50%;
    color: #fff;
    text-shadow: 0 1px 2px rgb(0 0 0 / 22%);
}

.path-marker {
    color: #f0a33b;
    font-size: 1.7vw;
    font-weight: 700;
}

.annotation-marker {
    display: grid;
    width: 1.7vw;
    height: 1.7vw;
    place-items: center;
    border-radius: 50%;
    color: #fff;
    background: #ef5b47;
    font-size: 0.72vw;
    font-weight: 700;
}

.annotation-kind {
    width: 100%;
}

.facility-presets,
.facility-preset-group {
    display: flex;
    flex-direction: column;
    gap: 0.4vw;
}

.facility-presets {
    gap: 0.65vw;
}

.facility-preset-group>strong {
    color: #657184;
    font-size: 0.64vw;
}

.facility-preset-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 0.3vw;
}

.facility-preset {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 0.18vw;
    align-items: center;
    padding: 0.3vw 0.16vw;
    border: 1px solid #d7dce5;
    border-radius: 0.38vw;
    color: #536174;
    background: rgb(255 255 255 / 78%);
    cursor: pointer;
}

.facility-preset>span {
    display: grid;
    width: 1.25vw;
    height: 1.25vw;
    place-items: center;
    border-radius: 50%;
    color: #fff;
    font-size: 0.66vw;
    text-shadow: 0 1px 1px rgb(0 0 0 / 28%);
}

.facility-preset small {
    max-width: 100%;
    overflow: hidden;
    font-size: 0.56vw;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.facility-preset.active {
    border-color: #3f6fd8;
    box-shadow: 0 0 0 1px rgb(63 111 216 / 18%);
    background: rgb(63 111 216 / 8%);
}

.facility-notes {
    border: 1px solid rgb(0 0 0 / 8%);
    border-radius: 0.5vw;
    padding: 0.6vw;
    background: rgb(255 255 255 / 72%);
}

.facility-notes span {
    color: #7b8492;
    font-size: 0.62vw;
}

.facility-notes p {
    margin: 0.3vw 0 0;
    color: #374151;
    font-size: 0.68vw;
    line-height: 1.5;
    white-space: pre-wrap;
}

.country-identity {
    display: flex;
    gap: 0.65vw;
    align-items: center;
}

.country-color-swatch {
    width: 1.7vw;
    height: 1.7vw;
    flex: none;
}

.country-identity div {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 0.12vw;
}

.country-identity strong {
    overflow: hidden;
    color: #1f2937;
    font-size: 0.9vw;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.country-identity small {
    color: #6b7280;
    font-size: 0.64vw;
}

.country-meta-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.45vw;
}

.country-meta-card,
.territory-breakdown {
    border: 1px solid rgb(0 0 0 / 8%);
    border-radius: 0.5vw;
    background: rgb(255 255 255 / 72%);
}

.country-meta-card {
    display: flex;
    flex-direction: column;
    gap: 0.22vw;
    padding: 0.55vw;
}

.country-meta-card span,
.territory-breakdown span {
    color: #7b8492;
    font-size: 0.62vw;
}

.country-meta-card strong,
.territory-breakdown strong {
    color: #27364a;
    font-size: 0.76vw;
}

.territory-breakdown {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.45vw;
    padding: 0.6vw;
}

.territory-breakdown div {
    display: flex;
    flex-direction: column;
    gap: 0.16vw;
}

.territory-breakdown p {
    grid-column: 1 / -1;
    margin: 0.15vw 0 0;
    color: #7b8492;
    font-size: 0.6vw;
    line-height: 1.45;
}

.country-details-form {
    display: flex;
    flex-direction: column;
    gap: 0.65vw;
}

.country-details-form textarea {
    width: 100%;
    resize: vertical;
    box-sizing: border-box;
    border: 1px solid #cbd5e1;
    border-radius: 0.4vw;
    padding: 0.5vw;
    color: #1f2937;
    background: #ffffff;
    font: inherit;
    font-size: 0.7vw;
    line-height: 1.5;
}

.archive-actions {
    display: flex;
    flex-direction: column;
    gap: 0.45vw;
    border-top: 1px solid rgb(0 0 0 / 8%);
    padding-top: 0.7vw;
}

.archive-actions>p,
.archive-confirmation p {
    margin: 0;
    color: #6b7280;
    font-size: 0.64vw;
    line-height: 1.5;
}

.archive-trigger {
    align-self: flex-start;
    color: #8a5313;
}

.archive-confirmation {
    display: flex;
    flex-direction: column;
    gap: 0.5vw;
    border: 1px solid #d99a52;
    border-radius: 0.5vw;
    padding: 0.65vw;
    color: #684116;
    background: #fff5e6;
}

.archive-confirmation strong {
    font-size: 0.72vw;
}

.preview-label {
    color: #8a5313;
    background: #fff2cc;
}

.tool-hint,
.setting-note {
    margin: 0;
    font-size: 0.68vw;
    color: #6b7280;
    line-height: 1.5;
}

.prop-group,
.settings-section {
    display: flex;
    flex-direction: column;
    gap: 0.65vw;
}

.settings-section {
    padding: 0.7vw;
    border: 1px solid rgba(0, 0, 0, 0.08);
    border-radius: 0.55vw;
    background: rgba(255, 255, 255, 0.72);
}

.settings-section h3 {
    margin: 0;
    color: #374151;
    font-size: 0.76vw;
}

.rule-card,
.precision-note {
    padding: 0.75vw;
    border: 1px solid rgba(63, 111, 216, 0.22);
    border-radius: 0.55vw;
    background: rgba(63, 111, 216, 0.07);
    color: #374151;
}

.rule-card strong {
    font-size: 0.78vw;
    color: #244f9d;
}

.rule-card p,
.precision-note {
    margin: 0.45vw 0 0;
    font-size: 0.68vw;
    line-height: 1.55;
}

.prop-row,
.slider-field {
    display: grid;
    grid-template-columns: 5.2vw 1fr auto;
    align-items: center;
    gap: 0.5vw;
    font-size: 0.7vw;
    color: #374151;
}

.prop-value,
.slider-field output {
    min-width: 2.7vw;
    text-align: right;
    color: #1f2937;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
}

.stacked-field {
    display: flex;
    flex-direction: column;
    gap: 0.3vw;
    font-size: 0.68vw;
    color: #4b5563;
}

.stacked-field input,
.stacked-field select,
.stacked-field textarea {
    width: 100%;
    box-sizing: border-box;
    border: 1px solid #cbd5e1;
    border-radius: 0.4vw;
    padding: 0.42vw 0.5vw;
    color: #1f2937;
    background: #ffffff;
    font-size: 0.72vw;
}

.stacked-field textarea {
    resize: vertical;
    font: inherit;
    line-height: 1.5;
}

.button-row,
.apply-row {
    display: flex;
    gap: 0.4vw;
}

.apply-row {
    margin-top: auto;
}

.apply-row button {
    flex: 1;
}

.primary-btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
}

.segmented {
    display: flex;
}

.seg-btn {
    flex: 1;
    font-size: 0.66vw;
    padding: 0.3vw 0;
    border: 1px solid #cbd5e1;
    background: #ffffff;
    color: #4b5563;
    cursor: pointer;
}

.seg-btn:first-child {
    border-radius: 0.4vw 0 0 0.4vw;
}

.seg-btn:last-child {
    border-radius: 0 0.4vw 0.4vw 0;
}

.seg-btn+.seg-btn {
    margin-left: -1px;
}

.seg-btn.active {
    background: #3f6fd8;
    border-color: #3f6fd8;
    color: #ffffff;
    z-index: 1;
}

.message {
    margin: 0;
    padding: 0.5vw 0.6vw;
    border-radius: 0.4vw;
    font-size: 0.68vw;
}

.message.error {
    color: #9f2d2d;
    background: #fde8e8;
}

.message.success {
    color: #246b45;
    background: #e3f6eb;
}

.message.warning {
    color: #ff9736;
    background: #e3f6eb;
}

.history-warning {
    display: flex;
    flex-direction: column;
    gap: 0.5vw;
    padding: 0.7vw;
    border: 1px solid #d99a52;
    border-radius: 0.5vw;
    background: #fff5e6;
    color: #684116;
    font-size: 0.68vw;
}

.history-warning p {
    margin: 0;
    line-height: 1.5;
}

.danger-btn {
    padding: 0.35vw 0.6vw;
    border: 1px solid #b14b43;
    border-radius: 0.4vw;
    background: #ffffff;
    color: #9f2d2d;
    font-size: 0.68vw;
    cursor: pointer;
}

.quality-option {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.55vw 0.65vw;
    border: 1px solid #d5dae2;
    border-radius: 0.45vw;
    background: #ffffff;
    color: #374151;
    font-size: 0.72vw;
    cursor: pointer;
}

.quality-option small {
    color: #7b8492;
}

.quality-option.active {
    border-color: #3f6fd8;
    background: rgba(63, 111, 216, 0.08);
}

.precision-note {
    margin: 0;
    color: #49617f;
}

.debug-toggle {
    display: flex;
    gap: 0.55vw;
    align-items: flex-start;
    padding: 0.6vw;
    border: 1px dashed #c45380;
    border-radius: 0.45vw;
    color: #663047;
    background: rgb(255 239 246 / 72%);
    cursor: pointer;
}

.display-toggle {
    display: flex;
    gap: 0.55vw;
    align-items: flex-start;
    padding: 0.45vw 0;
    color: #374151;
    cursor: pointer;
}

.display-toggle input { margin-top: 0.12vw; }
.display-toggle span { display: flex; min-width: 0; flex-direction: column; gap: 0.12vw; }
.display-toggle strong { font-size: 0.7vw; }
.display-toggle small { color: #7b8492; font-size: 0.61vw; line-height: 1.4; }

.debug-toggle input {
    margin-top: 0.12vw;
}

.debug-toggle span {
    display: flex;
    flex-direction: column;
    gap: 0.2vw;
}

.debug-toggle strong {
    font-size: 0.7vw;
}

.debug-toggle small {
    color: #88576b;
    font-size: 0.62vw;
    line-height: 1.4;
}
</style>
