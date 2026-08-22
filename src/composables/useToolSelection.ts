import type { ToolId } from '@/types/editor';
import { useCountryCreationStore } from '@/stores/countryCreation';
import { useCountrySelectionStore } from '@/stores/countrySelection';
import { useEditorStore } from '@/stores/editor';
import { useTerritoryOverlayStore } from '@/stores/territoryOverlay';

export function useToolSelection(): (tool: ToolId) => void {
    const editorStore = useEditorStore();
    const countryCreationStore = useCountryCreationStore();
    const countrySelectionStore = useCountrySelectionStore();
    const overlayStore = useTerritoryOverlayStore();

    return (tool: ToolId): void => {
        if (tool === 'country') {
            editorStore.selectTool(tool);
            if (countrySelectionStore.selectedCountryId) {
                countryCreationStore.cancelCreation();
                overlayStore.beginOverlay(countrySelectionStore.selectedCountryId);
            } else {
                overlayStore.cancelOverlay();
                countryCreationStore.beginNaming();
            }
            return;
        }
        countryCreationStore.cancelCreation();
        overlayStore.cancelOverlay();
        editorStore.selectTool(tool);
    };
}
