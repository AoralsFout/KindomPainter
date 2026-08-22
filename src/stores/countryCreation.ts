import { computed, ref, shallowRef, watch } from 'vue';
import { defineStore } from 'pinia';
import { validateNewCountryName } from '@/domain/countryName';
import { assignCountryColor, createUniqueEntityId } from '@/domain/identity';
import type { Country } from '@/domain/model';
import { useProjectStore } from './project';
import { useTerritoryPreviewStore } from './territoryPreview';

export type CountryCreationPhase = 'idle' | 'naming' | 'drawing';

export type ConfirmCountryNameResult =
    | { readonly status: 'ready'; readonly country: Readonly<Country> }
    | { readonly status: 'invalid'; readonly message: string };

/** 新国家在领土确认前始终只是编辑会话草稿，不写入 WorldProject。 */
export const useCountryCreationStore = defineStore('country-creation', () => {
    const projectStore = useProjectStore();
    const territoryPreviewStore = useTerritoryPreviewStore();
    const phase = ref<CountryCreationPhase>('idle');
    const draftName = ref('');
    const targetColor = ref('');
    const validationMessage = ref<string | null>(null);
    const pendingCountry = shallowRef<Readonly<Country> | null>(null);
    const isActive = computed(() => phase.value !== 'idle');

    function beginNaming(): void {
        if (phase.value !== 'idle') return;
        draftName.value = '';
        targetColor.value = assignCountryColor(
            projectStore.project.countries.map((country) => country.color),
        );
        validationMessage.value = null;
        pendingCountry.value = null;
        phase.value = 'naming';
    }

    function updateDraftName(name: string): void {
        draftName.value = name;
        validationMessage.value = null;
    }

    function confirmName(): ConfirmCountryNameResult {
        if (phase.value !== 'naming') {
            throw new Error('当前不在新国家命名阶段');
        }
        const result = validateNewCountryName(
            draftName.value,
            projectStore.project.countries,
        );
        if (!result.valid) {
            validationMessage.value = result.message;
            return Object.freeze({ status: 'invalid', message: result.message });
        }
        const country = Object.freeze<Country>({
            id: createUniqueEntityId(
                'country',
                projectStore.project.countries.map((existing) => existing.id),
            ),
            name: result.name,
            color: targetColor.value,
        });
        draftName.value = result.name;
        validationMessage.value = null;
        pendingCountry.value = country;
        phase.value = 'drawing';
        return Object.freeze({ status: 'ready', country });
    }

    function cancelCreation(): void {
        territoryPreviewStore.cancelCandidatePreview();
        phase.value = 'idle';
        draftName.value = '';
        targetColor.value = '';
        validationMessage.value = null;
        pendingCountry.value = null;
    }

    // 载入另一个项目时，不允许旧项目的瞬时国家草稿继续存在。
    watch(() => projectStore.project.id, cancelCreation, { flush: 'sync' });

    return {
        phase,
        draftName,
        targetColor,
        validationMessage,
        pendingCountry,
        isActive,
        beginNaming,
        updateDraftName,
        confirmName,
        cancelCreation,
    };
});
