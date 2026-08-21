import { defineStore } from 'pinia';
import { reactive, ref } from 'vue';
import type {
    ArrowBrushOptions,
    FacilityBrushOptions,
    PathBrushOptions,
    ToolId,
} from '@/types/editor';

// 编辑器瞬态状态：当前工具和尚未进入领域模型的显示选项。
export const useEditorStore = defineStore('editor', () => {
    const activeTool = ref<ToolId>('cursor');

    const facility = reactive<FacilityBrushOptions>({ color: '#e89b3c', size: 1, shape: 'circle' });
    const path = reactive<PathBrushOptions>({ color: '#4a7fe0', width: 3, style: 'solid' });
    const arrow = reactive<ArrowBrushOptions>({ color: '#e0533f', width: 3, headSize: 1.1 });

    const selectTool = (tool: ToolId) => {
        activeTool.value = tool;
    };

    return {
        activeTool,
        facility,
        path,
        arrow,
        selectTool,
    };
});
