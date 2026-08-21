<script setup lang="ts">
import type { ToolId } from '@/types/editor';

defineProps<{ tool: ToolId }>();
</script>

<template>
    <svg
        class="tool-icon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
    >
        <!-- 鼠标:指针箭头 -->
        <template v-if="tool === 'cursor'">
            <path d="M5 3l14 8-6.4 1.4L10 19z" fill="currentColor" stroke="none" />
        </template>
        <!-- 国家画笔:画笔 -->
        <template v-else-if="tool === 'country'">
            <path d="M9.06 11.9l8.07-8.06a2.85 2.85 0 1 1 4.03 4.03l-8.06 8.08" />
            <path d="M7.07 14.94c-1.66 0-3 1.35-3 3.02 0 1.33-2.5 1.52-2 2.02 1.08 1.1 2.49 2.02 4 2.02 2.2 0 4-1.8 4-4.04a3.01 3.01 0 0 0-3-3.02z" />
        </template>
        <!-- 设施标签:地图图钉 -->
        <template v-else-if="tool === 'facility'">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
            <circle cx="12" cy="10" r="3" />
        </template>
        <!-- 路径画笔:钢笔 -->
        <template v-else-if="tool === 'path'">
            <path d="M12 19l7-7 3 3-7 7-3-3z" />
            <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z" />
            <circle cx="11" cy="11" r="2" />
        </template>
        <!-- 箭头 -->
        <template v-else>
            <line x1="5" y1="12" x2="19" y2="12" />
            <polyline points="12 5 19 12 12 19" />
        </template>
    </svg>
</template>

<style scoped>
.tool-icon {
    width: 100%;
    height: 100%;
}
</style>
