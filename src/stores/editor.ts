import { defineStore } from 'pinia';
import { reactive, ref } from 'vue';
import type {
    ArrowBrushOptions,
    CountryBrushOptions,
    FacilityBrushOptions,
    PathBrushOptions,
    Selection,
    ToolId,
} from '@/types/editor';
import { makeVirtualCountry } from '@/utils/virtualCountry';

// 编辑器全局状态:当前工具、各画笔属性、选中对象
export const useEditorStore = defineStore('editor', () => {
    // 当前选中的工具(底部工具栏)
    const activeTool = ref<ToolId>('country');

    // 各画笔的独立属性(右侧面板编辑,互不干扰)
    const country = reactive<CountryBrushOptions>({ color: '#d9604a', size: 0.9, hardness: 0.55 });
    const facility = reactive<FacilityBrushOptions>({ color: '#e89b3c', size: 1, shape: 'circle' });
    const path = reactive<PathBrushOptions>({ color: '#4a7fe0', width: 3, style: 'solid' });
    const arrow = reactive<ArrowBrushOptions>({ color: '#e0533f', width: 3, headSize: 1.1 });

    // 当前选中对象(占位:暂无拾取,先显示虚拟国家)
    const selection = ref<Selection>({ kind: 'country', country: makeVirtualCountry() });

    const selectTool = (tool: ToolId) => {
        activeTool.value = tool;
    };

    // 占位:随机换一个虚拟国家作为选中对象
    const selectVirtualCountry = () => {
        selection.value = { kind: 'country', country: makeVirtualCountry() };
    };

    const clearSelection = () => {
        selection.value = null;
    };

    return {
        activeTool,
        country,
        facility,
        path,
        arrow,
        selection,
        selectTool,
        selectVirtualCountry,
        clearSelection,
    };
});
