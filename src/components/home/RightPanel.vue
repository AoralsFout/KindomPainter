<script setup lang="ts">
import { computed } from 'vue';
import { storeToRefs } from 'pinia';
import { TOOL_LIST, type FacilityShape, type PathLineStyle } from '@/types/editor';
import { useEditorStore } from '@/stores/editor';

const store = useEditorStore();
const { activeTool } = storeToRefs(store);

const activeToolDef = computed(() => TOOL_LIST.find((t) => t.id === activeTool.value)!);

const SHAPES: { value: FacilityShape; label: string }[] = [
    { value: 'circle', label: '圆形' },
    { value: 'square', label: '方形' },
    { value: 'triangle', label: '三角' },
];

const LINE_STYLES: { value: PathLineStyle; label: string }[] = [
    { value: 'solid', label: '实线' },
    { value: 'dashed', label: '虚线' },
];
</script>

<template>
    <aside class="right-panel panel">
        <header class="panel-header">
            <h2>画笔属性</h2>
            <span class="tool-name">{{ activeToolDef.label }}</span>
        </header>

        <!-- 鼠标工具:没有可配置的画笔属性 -->
        <div v-if="activeTool === 'cursor'" class="empty-tip">
            <p class="tip-main">{{ activeToolDef.hint }}</p>
            <p class="tip-sub">在下方工具栏选择画笔<br />以配置其属性</p>
        </div>

        <template v-else>
            <p class="tool-hint">{{ activeToolDef.hint }}</p>

            <!-- 国家画笔 -->
            <section v-if="activeTool === 'country'" class="prop-group">
                <label class="prop-row">
                    <span class="prop-label">填充颜色</span>
                    <input v-model="store.country.color" type="color" class="color-input" />
                </label>
                <label class="prop-row">
                    <span class="prop-label">笔刷尺寸</span>
                    <input v-model.number="store.country.size" type="range" min="0.2" max="3" step="0.1" />
                    <span class="prop-value">{{ store.country.size.toFixed(1) }}</span>
                </label>
                <label class="prop-row">
                    <span class="prop-label">边缘硬度</span>
                    <input v-model.number="store.country.hardness" type="range" min="0" max="1" step="0.05" />
                    <span class="prop-value">{{ Math.round(store.country.hardness * 100) }}%</span>
                </label>
            </section>

            <!-- 设施标签 -->
            <section v-else-if="activeTool === 'facility'" class="prop-group">
                <label class="prop-row">
                    <span class="prop-label">标记颜色</span>
                    <input v-model="store.facility.color" type="color" class="color-input" />
                </label>
                <label class="prop-row">
                    <span class="prop-label">标记尺寸</span>
                    <input v-model.number="store.facility.size" type="range" min="0.5" max="3" step="0.1" />
                    <span class="prop-value">{{ store.facility.size.toFixed(1) }}</span>
                </label>
                <div class="prop-row">
                    <span class="prop-label">标记形状</span>
                    <div class="segmented">
                        <button
                            v-for="shape in SHAPES"
                            :key="shape.value"
                            type="button"
                            class="seg-btn"
                            :class="{ active: store.facility.shape === shape.value }"
                            @click="store.facility.shape = shape.value"
                        >
                            {{ shape.label }}
                        </button>
                    </div>
                </div>
            </section>

            <!-- 路径画笔 -->
            <section v-else-if="activeTool === 'path'" class="prop-group">
                <label class="prop-row">
                    <span class="prop-label">路径颜色</span>
                    <input v-model="store.path.color" type="color" class="color-input" />
                </label>
                <label class="prop-row">
                    <span class="prop-label">路径宽度</span>
                    <input v-model.number="store.path.width" type="range" min="1" max="10" step="0.5" />
                    <span class="prop-value">{{ store.path.width.toFixed(1) }}</span>
                </label>
                <div class="prop-row">
                    <span class="prop-label">线条样式</span>
                    <div class="segmented">
                        <button
                            v-for="style in LINE_STYLES"
                            :key="style.value"
                            type="button"
                            class="seg-btn"
                            :class="{ active: store.path.style === style.value }"
                            @click="store.path.style = style.value"
                        >
                            {{ style.label }}
                        </button>
                    </div>
                </div>
            </section>

            <!-- 箭头 -->
            <section v-else class="prop-group">
                <label class="prop-row">
                    <span class="prop-label">箭头颜色</span>
                    <input v-model="store.arrow.color" type="color" class="color-input" />
                </label>
                <label class="prop-row">
                    <span class="prop-label">线宽</span>
                    <input v-model.number="store.arrow.width" type="range" min="1" max="10" step="0.5" />
                    <span class="prop-value">{{ store.arrow.width.toFixed(1) }}</span>
                </label>
                <label class="prop-row">
                    <span class="prop-label">箭头大小</span>
                    <input v-model.number="store.arrow.headSize" type="range" min="0.5" max="2.5" step="0.1" />
                    <span class="prop-value">{{ store.arrow.headSize.toFixed(1) }}</span>
                </label>
            </section>
        </template>
    </aside>
</template>

<style scoped>
.right-panel {
    display: flex;
    flex-direction: column;
    gap: 0.8vw;
    padding: 1vw;
    overflow-y: auto;
}

.tool-name {
    font-size: 0.7vw;
    color: #3f6fd8;
    background: rgba(63, 111, 216, 0.1);
    padding: 0.15vw 0.5vw;
    border-radius: 0.3vw;
}

.tool-hint {
    margin: 0;
    font-size: 0.7vw;
    color: #6b7280;
    line-height: 1.5;
}

.prop-group {
    display: flex;
    flex-direction: column;
    gap: 0.7vw;
}

.prop-row {
    display: grid;
    grid-template-columns: 5.2vw 1fr auto;
    align-items: center;
    gap: 0.5vw;
    font-size: 0.72vw;
    color: #374151;
}

.prop-label {
    white-space: nowrap;
}

.prop-value {
    min-width: 2.6vw;
    text-align: right;
    color: #1f2937;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
}

.segmented {
    display: flex;
}

.seg-btn {
    flex: 1;
    font-size: 0.68vw;
    padding: 0.3vw 0;
    border: 1px solid #cbd5e1;
    background: #ffffff;
    color: #4b5563;
    cursor: pointer;
    white-space: nowrap;
    transition: background 0.15s ease, color 0.15s ease;

    &:first-child {
        border-radius: 0.4vw 0 0 0.4vw;
    }

    &:last-child {
        border-radius: 0 0.4vw 0.4vw 0;
    }

    & + & {
        margin-left: -1px;
    }

    &.active {
        background: #3f6fd8;
        border-color: #3f6fd8;
        color: #ffffff;
        z-index: 1;
    }
}
</style>
