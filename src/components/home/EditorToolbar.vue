<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { TOOL_LIST, type ToolId } from '@/types/editor';
import { useEditorStore } from '@/stores/editor';
import ToolIcon from './ToolIcon.vue';
import { useToolSelection } from '@/composables/useToolSelection';

const store = useEditorStore();
const { activeTool } = storeToRefs(store);
const selectTool = useToolSelection();
const shortcuts: Readonly<Record<ToolId, string>> = Object.freeze({
    cursor: 'Z', country: 'X', facility: 'C', path: 'V', arrow: 'B',
});
</script>

<template>
    <nav class="editor-toolbar" aria-label="绘制工具">
        <div class="tool-items">
            <button
                v-for="tool in TOOL_LIST"
                :key="tool.id"
                class="tool-item"
                :class="{ active: activeTool === tool.id }"
                :aria-pressed="activeTool === tool.id"
                :title="`${tool.hint}（${shortcuts[tool.id]}）`"
                @click="selectTool(tool.id)"
            >
                <span class="tool-item-icon">
                    <ToolIcon :tool="tool.id" />
                </span>
                <span class="tool-item-title">{{ tool.label }} · {{ shortcuts[tool.id] }}</span>
            </button>
        </div>
    </nav>
</template>

<style scoped>
.editor-toolbar {
    display: flex;
    justify-content: center;
    align-items: center;
}

.tool-items {
    display: flex;
    flex-direction: row;
    gap: 0.6vw;
    background: rgba(255, 255, 255, 0.94);
    border-radius: 1vw 1vw 0 0;
    padding: 0.4vw 2vw;
    box-shadow: 0 -0.3vw 1.2vw rgba(0, 0, 0, 0.18);
    border: 1px solid rgba(0, 0, 0, 0.08);
    border-bottom: none;
    pointer-events: auto;
}

.tool-item {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.25vw;
    width: 4vw;
    padding: 0.35vw 0.3vw;
    border: none;
    border-radius: 0.6vw;
    background: transparent;
    cursor: pointer;
    transition: background 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease;
    color: #4b5563;

    &:hover {
        background: rgba(63, 111, 216, 0.1);
        transform: translateY(-0.1vw);
    }

    &.active {
        background: #3f6fd8;
        color: #ffffff;
        box-shadow: 0 0.2vw 0.6vw rgba(63, 111, 216, 0.45);
    }
}

.tool-item-icon {
    width: 1.4vw;
    height: 1.4vw;
}

.tool-item-title {
    font-size: clamp(.68rem, .68vw, .8rem);
    white-space: nowrap;
}
</style>
