import { onMounted, onUnmounted } from 'vue';
import { isTextEditingTarget } from '@/domain/timelineKeyboard';
import { useProjectStore } from '@/stores/project';

export function useCommandKeyboard(): void {
    const projectStore = useProjectStore();
    const handleKeydown = (event: KeyboardEvent): void => {
        if ((!event.ctrlKey && !event.metaKey) || event.altKey || isTextEditingTarget(event.target)) return;
        const key = event.key.toLowerCase();
        const isUndo = key === 'z' && !event.shiftKey;
        const isRedo = key === 'y' || (key === 'z' && event.shiftKey);
        if (!isUndo && !isRedo) return;
        const changed = isUndo ? projectStore.undo() : projectStore.redo();
        if (changed) event.preventDefault();
    };
    onMounted(() => window.addEventListener('keydown', handleKeydown));
    onUnmounted(() => window.removeEventListener('keydown', handleKeydown));
}
