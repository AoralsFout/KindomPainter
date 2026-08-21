import { computed, ref, watch } from 'vue';
import { defineStore } from 'pinia';
import { validateWorldProject, WorldProjectCodecError } from '@/domain/codec';
import { cloneTerrainConfig, type TerrainConfig } from '@/domain/terrain';
import { useProjectStore } from './project';

export type TerrainApplyResult =
    | { status: 'applied' }
    | { status: 'requires-history-decision' };

export const useTerrainSettingsStore = defineStore('terrain-settings', () => {
    const projectStore = useProjectStore();
    const draft = ref<TerrainConfig | null>(null);

    const isPreviewing = computed(() => draft.value !== null);
    const effectiveTerrain = computed(() => draft.value ?? projectStore.project.terrain);
    const hasChanges = computed(() => (
        draft.value !== null
        && JSON.stringify(draft.value) !== JSON.stringify(projectStore.project.terrain)
    ));
    const hasWorldContent = computed(() => (
        projectStore.project.countries.length > 0
        || projectStore.project.branches.some((branch) => branch.events.length > 0)
    ));

    function beginPreview(): void {
        draft.value = cloneTerrainConfig(projectStore.project.terrain);
    }

    function updateDraft(nextTerrain: TerrainConfig): void {
        if (!draft.value) throw new Error('请先开始地形预览');
        const candidate = { ...projectStore.project, terrain: nextTerrain };
        const result = validateWorldProject(candidate);
        if (!result.valid) {
            throw new WorldProjectCodecError(
                'invalid-project',
                '地形预览参数无效',
                result.issues,
            );
        }
        draft.value = cloneTerrainConfig(nextTerrain);
    }

    function discardPreview(): void {
        draft.value = null;
    }

    function applyPreview(): TerrainApplyResult {
        if (!draft.value) throw new Error('没有可应用的地形预览');
        if (hasWorldContent.value) return { status: 'requires-history-decision' };
        projectStore.replaceTerrainConfig(cloneTerrainConfig(draft.value));
        draft.value = null;
        return { status: 'applied' };
    }

    function applyPreviewToNewWorld(): void {
        if (!draft.value) throw new Error('没有可应用的地形预览');
        const terrain = cloneTerrainConfig(draft.value);
        projectStore.createNewProject({
            name: projectStore.project.name,
            terrain,
        });
        draft.value = null;
    }

    function applyPreviewWithHistoryReprojection(): void {
        if (!draft.value) throw new Error('没有可应用的地形预览');
        projectStore.replaceTerrainConfig(cloneTerrainConfig(draft.value));
        draft.value = null;
    }

    watch(
        () => projectStore.project.id,
        () => {
            draft.value = null;
        },
    );

    return {
        draft,
        isPreviewing,
        effectiveTerrain,
        hasChanges,
        hasWorldContent,
        beginPreview,
        updateDraft,
        discardPreview,
        applyPreview,
        applyPreviewToNewWorld,
        applyPreviewWithHistoryReprojection,
    };
});
