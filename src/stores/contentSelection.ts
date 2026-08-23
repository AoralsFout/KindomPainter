import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import type { EntityId } from '@/domain/model';

export type ContentSelection =
    | { type: 'facility'; id: EntityId }
    | { type: 'path'; id: EntityId }
    | { type: 'annotation'; id: EntityId };

export const useContentSelectionStore = defineStore('content-selection', () => {
    const selection = ref<ContentSelection | null>(null);
    const selectedFacilityId = computed(() => selection.value?.type === 'facility' ? selection.value.id : null);
    const selectedPathId = computed(() => selection.value?.type === 'path' ? selection.value.id : null);
    const selectedAnnotationId = computed(() => selection.value?.type === 'annotation' ? selection.value.id : null);
    const selectFacility = (id: EntityId) => { selection.value = { type: 'facility', id }; };
    const selectPath = (id: EntityId) => { selection.value = { type: 'path', id }; };
    const selectAnnotation = (id: EntityId) => { selection.value = { type: 'annotation', id }; };
    const clear = () => { selection.value = null; };
    return { selection, selectedFacilityId, selectedPathId, selectedAnnotationId, selectFacility, selectPath, selectAnnotation, clear };
});
