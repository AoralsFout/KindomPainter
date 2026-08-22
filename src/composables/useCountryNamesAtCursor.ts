import { computed, type ComputedRef } from 'vue';
import { storeToRefs } from 'pinia';
import { replayCountryNames } from '@/domain/countryNameHistory';
import type { EntityId } from '@/domain/model';
import { useProjectStore } from '@/stores/project';

export function useCountryNamesAtCursor(): ComputedRef<ReadonlyMap<EntityId, string>> {
    const projectStore = useProjectStore();
    const { project, activeBranch, currentDate, currentEventId } = storeToRefs(projectStore);
    return computed(() => replayCountryNames(
        project.value.countries,
        activeBranch.value?.events ?? [],
        currentDate.value,
        currentEventId.value,
    ));
}
