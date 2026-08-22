import { computed, ref, watch } from 'vue';
import { defineStore } from 'pinia';
import type { EntityId } from '@/domain/model';
import { useProjectStore } from './project';

/** 国家选择属于编辑会话，不写入项目文件。 */
export const useCountrySelectionStore = defineStore('country-selection', () => {
    const projectStore = useProjectStore();
    const selectedCountryId = ref<EntityId | null>(null);
    const selectedCountry = computed(() => (
        projectStore.project.countries.find((country) => country.id === selectedCountryId.value)
        ?? null
    ));

    function selectCountry(countryId: EntityId): void {
        if (!projectStore.project.countries.some((country) => country.id === countryId)) {
            throw new Error(`国家不存在：${countryId}`);
        }
        selectedCountryId.value = countryId;
    }

    function clearSelection(): void {
        selectedCountryId.value = null;
    }

    watch(
        () => projectStore.project,
        (project) => {
            if (selectedCountryId.value
                && !project.countries.some((country) => country.id === selectedCountryId.value)) {
                clearSelection();
            }
        },
        { flush: 'sync' },
    );

    return {
        selectedCountryId,
        selectedCountry,
        selectCountry,
        clearSelection,
    };
});
