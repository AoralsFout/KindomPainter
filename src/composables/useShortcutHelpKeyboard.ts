import { onMounted, onUnmounted } from 'vue';
import { blocksUnmodifiedEditorShortcut } from '@/domain/keyboardShortcuts';
import { useEditorStore } from '@/stores/editor';

export function useShortcutHelpKeyboard(): void {
    const editorStore = useEditorStore();
    const handleKeydown = (event: KeyboardEvent): void => {
        if (blocksUnmodifiedEditorShortcut(event)) return;
        if (event.key === '?' || (event.key === '/' && event.shiftKey)) {
            event.preventDefault();
            editorStore.setShortcutHelpOpen(!editorStore.shortcutHelpOpen);
        } else if (event.key === 'Escape' && editorStore.shortcutHelpOpen) {
            event.preventDefault();
            editorStore.setShortcutHelpOpen(false);
        }
    };
    onMounted(() => window.addEventListener('keydown', handleKeydown));
    onUnmounted(() => window.removeEventListener('keydown', handleKeydown));
}
