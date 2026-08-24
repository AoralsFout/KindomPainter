import { onMounted, onUnmounted } from 'vue';
import { timelineKeyboardAction } from '@/domain/timelineKeyboard';
import { blocksUnmodifiedEditorShortcut } from '@/domain/keyboardShortcuts';
import { useProjectStore } from '@/stores/project';

export function useTimelineKeyboard(): void {
    const projectStore = useProjectStore();
    const handleKeyDown = (event: KeyboardEvent): void => {
        if (blocksUnmodifiedEditorShortcut(event)) return;
        const action = timelineKeyboardAction(event.key, event.shiftKey);
        if (!action) return;
        event.preventDefault();
        projectStore.pauseTimeline();
        if (action.type === 'event') {
            projectStore.stepTimeline(action.delta);
        } else {
            projectStore.setCurrentDate({
                year: Math.max(0, projectStore.currentDate.year + action.delta),
            });
        }
    };
    onMounted(() => window.addEventListener('keydown', handleKeyDown));
    onUnmounted(() => window.removeEventListener('keydown', handleKeyDown));
}
