import { onMounted, onUnmounted } from 'vue';
import { blocksUnmodifiedEditorShortcut } from '@/domain/keyboardShortcuts';
import { toolForKeyboardKey } from '@/domain/toolKeyboard';
import { useToolSelection } from '@/composables/useToolSelection';

export function useToolKeyboard(): void {
    const selectTool = useToolSelection();
    const handleKeyDown = (event: KeyboardEvent): void => {
        if (blocksUnmodifiedEditorShortcut(event)) return;
        const tool = toolForKeyboardKey(event.key);
        if (!tool) return;
        event.preventDefault();
        selectTool(tool);
    };
    onMounted(() => window.addEventListener('keydown', handleKeyDown));
    onUnmounted(() => window.removeEventListener('keydown', handleKeyDown));
}
