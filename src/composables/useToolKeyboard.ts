import { onMounted, onUnmounted } from 'vue';
import { isTextEditingTarget } from '@/domain/timelineKeyboard';
import { toolForKeyboardKey } from '@/domain/toolKeyboard';
import { useToolSelection } from '@/composables/useToolSelection';

export function useToolKeyboard(): void {
    const selectTool = useToolSelection();
    const handleKeyDown = (event: KeyboardEvent): void => {
        if (event.altKey || event.ctrlKey || event.metaKey || isTextEditingTarget(event.target)) return;
        const tool = toolForKeyboardKey(event.key);
        if (!tool) return;
        event.preventDefault();
        selectTool(tool);
    };
    onMounted(() => window.addEventListener('keydown', handleKeyDown));
    onUnmounted(() => window.removeEventListener('keydown', handleKeyDown));
}
