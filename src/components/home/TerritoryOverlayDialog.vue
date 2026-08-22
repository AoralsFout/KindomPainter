<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { useEditorStore } from '@/stores/editor';
import { useTerritoryOverlayStore } from '@/stores/territoryOverlay';

const overlayStore = useTerritoryOverlayStore();
const editorStore = useEditorStore();
const {
    phase, targetName, targetColor, drawingError, capturedPointCount,
    candidate, affectedCountries, title, description, tagsText,
} = storeToRefs(overlayStore);

function cancel(): void {
    overlayStore.cancelOverlay();
    editorStore.selectTool('cursor');
}

function commit(): void {
    const result = overlayStore.commitOverlay();
    if (result.status === 'committed') editorStore.selectTool('cursor');
}
</script>

<template>
    <Teleport to="body">
        <section v-if="phase !== 'idle'" class="overlay-status panel" :class="{ preview: phase === 'preview' }">
            <span class="target-color" :style="{ backgroundColor: targetColor }"></span>
            <div class="overlay-content">
                <strong>{{ phase === 'preview' ? '确认领土覆盖' : `为“${targetName}”绘制覆盖区域` }}</strong>
                <p v-if="drawingError" class="error" role="alert">{{ drawingError }}</p>
                <template v-else-if="phase === 'drawing'">
                    <p v-if="capturedPointCount > 1">正在记录轨迹（{{ capturedPointCount }} 个采样点）</p>
                    <p v-else>从目标的同一片连通领土起笔，划出边界并回到该区域</p>
                </template>
                <template v-else>
                    <p>
                        将覆盖 {{ candidate?.cells.length.toLocaleString() }} 格
                        （陆地 {{ candidate?.landCellCount.toLocaleString() }}，水域 {{ candidate?.waterCellCount.toLocaleString() }}）
                    </p>
                    <p v-if="affectedCountries.length">
                        受影响：{{ affectedCountries.map((item) => `${item.country.name} ${item.cellCount.toLocaleString()} 格`).join('；') }}
                    </p>
                    <p v-else>不覆盖其他国家现有领土</p>
                    <div class="metadata-grid">
                        <label>事件标题<input v-model="title" placeholder="留空使用稳定默认标题" /></label>
                        <label>标签<input v-model="tagsText" placeholder="战争，边境（逗号分隔）" /></label>
                        <label class="wide">说明<textarea v-model="description" rows="2" placeholder="可选的历史说明"></textarea></label>
                    </div>
                </template>
            </div>
            <div class="actions">
                <button v-if="phase === 'preview'" class="primary-btn" type="button" @click="commit">确认写入历史</button>
                <button v-if="phase === 'preview'" class="ghost-btn" type="button" @click="overlayStore.retryDrawing">重新画线</button>
                <button class="ghost-btn" type="button" @click="cancel">取消</button>
            </div>
        </section>
    </Teleport>
</template>

<style scoped>
.overlay-status { position: fixed; top: 4rem; left: 50%; z-index: 91; display: grid; grid-template-columns: auto minmax(24rem, 1fr) auto; gap: .75rem; align-items: start; width: min(52rem, calc(100vw - 2rem)); padding: .8rem; border-radius: .7rem; box-shadow: 0 .6rem 1.5rem rgb(15 23 42 / 18%); transform: translateX(-50%); }
.target-color { width: 1rem; height: 1rem; margin-top: .15rem; border-radius: 50%; box-shadow: inset 0 0 0 1px rgb(0 0 0 / 18%); }
.overlay-content { display: flex; flex-direction: column; gap: .25rem; }
.overlay-content strong { color: #1f2937; font-size: .84rem; }
.overlay-content p { margin: 0; color: #6b7280; font-size: .74rem; }
.overlay-content p.error { color: #b42318; }
.actions { display: flex; flex-direction: column; gap: .35rem; }
.metadata-grid { display: grid; grid-template-columns: 1fr 1fr; gap: .4rem; margin-top: .35rem; }
.metadata-grid label { display: flex; flex-direction: column; gap: .2rem; color: #4b5563; font-size: .68rem; }
.metadata-grid label.wide { grid-column: 1 / -1; }
.metadata-grid input, .metadata-grid textarea { box-sizing: border-box; width: 100%; border: 1px solid #cbd5e1; border-radius: .35rem; padding: .38rem .45rem; color: #1f2937; background: #fff; font: inherit; resize: vertical; }
</style>
