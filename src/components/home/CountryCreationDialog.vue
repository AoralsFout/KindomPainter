<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { useCountryCreationStore } from '@/stores/countryCreation';
import { useEditorStore } from '@/stores/editor';
import { useTerritoryPreviewStore } from '@/stores/territoryPreview';
import { useCountrySelectionStore } from '@/stores/countrySelection';

const creationStore = useCountryCreationStore();
const editorStore = useEditorStore();
const territoryPreviewStore = useTerritoryPreviewStore();
const countrySelectionStore = useCountrySelectionStore();
const {
    phase,
    draftName,
    targetColor,
    validationMessage,
    pendingCountry,
    drawingError,
    capturedPointCount,
} = storeToRefs(
    creationStore,
);
const previewCandidate = computed(() => territoryPreviewStore.activePreview?.candidate ?? null);
const nameInputRef = ref<HTMLInputElement | null>(null);

watch(phase, async (nextPhase) => {
    if (nextPhase !== 'naming') return;
    await nextTick();
    nameInputRef.value?.focus();
});

function updateName(event: Event): void {
    creationStore.updateDraftName((event.target as HTMLInputElement).value);
}

function confirmName(): void {
    const result = creationStore.confirmName();
    if (result.status === 'ready') editorStore.selectTool('country');
}

function cancel(): void {
    creationStore.cancelCreation();
    editorStore.selectTool('cursor');
}

function retryDrawing(): void {
    creationStore.retryDrawing();
    editorStore.selectTool('country');
}

function commitFoundation(): void {
    const result = creationStore.commitFoundation();
    if (result.status === 'committed') {
        countrySelectionStore.selectCountry(result.country.id);
        editorStore.selectTool('cursor');
        editorStore.openRightPanelTab('inspector');
    }
}
</script>

<template>
    <Teleport to="body">
        <div
            v-if="phase === 'naming'"
            class="country-dialog-backdrop"
            @click.self="cancel"
            @keydown.esc="cancel"
        >
            <section
                class="country-dialog panel"
                role="dialog"
                aria-modal="true"
                aria-labelledby="country-dialog-title"
            >
                <form @submit.prevent="confirmName">
                    <header>
                        <div>
                            <span class="dialog-eyebrow">新建国家</span>
                            <h2 id="country-dialog-title">先为国家命名</h2>
                        </div>
                        <span
                            class="country-color-preview"
                            :style="{ backgroundColor: targetColor }"
                            aria-hidden="true"
                        ></span>
                    </header>

                    <label for="country-name">国家名称</label>
                    <input
                        id="country-name"
                        ref="nameInputRef"
                        :value="draftName"
                        type="text"
                        autocomplete="off"
                        placeholder="例如：群山王国"
                        :aria-invalid="validationMessage !== null"
                        aria-describedby="country-name-help"
                        @input="updateName"
                    />
                    <p
                        id="country-name-help"
                        class="name-help"
                        :class="{ error: validationMessage }"
                        aria-live="polite"
                    >
                        {{ validationMessage ?? '名称确认后，在无主之地内部圈出闭合区域；轨迹可以经过水域。' }}
                    </p>

                    <div class="color-row">
                        <span>代表色</span>
                        <strong>{{ targetColor }}</strong>
                        <small>根据现有国家自动分配</small>
                    </div>

                    <footer>
                        <button class="ghost-btn" type="button" @click="cancel">取消</button>
                        <button class="primary-btn" type="submit">开始圈定领土</button>
                    </footer>
                </form>
            </section>
        </div>

        <section
            v-else-if="phase === 'drawing' || phase === 'preview'"
            class="country-drawing-status panel"
            :class="{ 'has-error': drawingError, 'has-preview': phase === 'preview' }"
            aria-live="polite"
        >
            <span
                class="drawing-color"
                :style="{ backgroundColor: pendingCountry?.color }"
                aria-hidden="true"
            ></span>
            <div>
                <strong>
                    {{ phase === 'preview' ? '领土预览已生成' : `正在创建“${pendingCountry?.name}”` }}
                </strong>
                <span v-if="drawingError" class="drawing-error" role="alert">
                    {{ drawingError }}；可直接重新画线
                </span>
                <span v-else-if="phase === 'preview'">
                    “{{ pendingCountry?.name }}”候选共
                    {{ previewCandidate?.cells.length.toLocaleString() }} 个领土单元
                    （陆地 {{ previewCandidate?.landCellCount.toLocaleString() }}，水域
                    {{ previewCandidate?.waterCellCount.toLocaleString() }}）
                </span>
                <span v-else-if="capturedPointCount > 1">
                    正在记录轨迹（{{ capturedPointCount }} 个采样点）
                </span>
                <span v-else>请在同一片无主之地内部画出闭环；可经过水域，但区域必须包含陆地</span>
            </div>
            <div class="drawing-actions">
                <button
                    v-if="phase === 'preview'"
                    class="primary-btn"
                    type="button"
                    @click="commitFoundation"
                >
                    确认建立国家
                </button>
                <button v-if="phase === 'preview'" class="ghost-btn" type="button" @click="retryDrawing">
                    重新圈选
                </button>
                <button class="ghost-btn" type="button" @click="cancel">取消创建</button>
            </div>
        </section>
    </Teleport>
</template>

<style scoped>
.country-dialog-backdrop {
    position: fixed;
    inset: 0;
    z-index: 100;
    display: grid;
    place-items: center;
    background: rgb(15 23 42 / 36%);
    backdrop-filter: blur(2px);
}

.country-dialog {
    width: min(28rem, calc(100vw - 2rem));
    padding: 1.25rem;
    border-radius: 0.8rem;
    box-shadow: 0 1.2rem 3rem rgb(15 23 42 / 24%);
}

.country-dialog form {
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
}

.country-dialog header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 0.35rem;
}

.dialog-eyebrow {
    color: #3f6fd8;
    font-size: 0.72rem;
    font-weight: 700;
}

.country-dialog h2 {
    margin: 0.15rem 0 0;
    color: #1f2937;
    font-size: 1.15rem;
}

.country-color-preview {
    width: 2.2rem;
    height: 2.2rem;
    border: 0.22rem solid #ffffff;
    border-radius: 50%;
    box-shadow: 0 0 0 1px rgb(15 23 42 / 18%), 0 0.2rem 0.5rem rgb(15 23 42 / 15%);
}

.country-dialog label {
    color: #374151;
    font-size: 0.82rem;
    font-weight: 600;
}

.country-dialog input {
    padding: 0.65rem 0.75rem;
    border: 1px solid #cbd5e1;
    border-radius: 0.45rem;
    color: #1f2937;
    font: inherit;
    outline: none;
}

.country-dialog input:focus {
    border-color: #3f6fd8;
    box-shadow: 0 0 0 3px rgb(63 111 216 / 14%);
}

.country-dialog input[aria-invalid='true'] {
    border-color: #c2413b;
}

.name-help {
    min-height: 1.1rem;
    margin: -0.25rem 0 0;
    color: #6b7280;
    font-size: 0.74rem;
}

.name-help.error {
    color: #b42318;
}

.color-row {
    display: grid;
    grid-template-columns: auto auto 1fr;
    gap: 0.5rem;
    align-items: center;
    padding: 0.65rem 0.75rem;
    border-radius: 0.5rem;
    color: #4b5563;
    background: rgb(63 111 216 / 7%);
    font-size: 0.76rem;
}

.color-row strong {
    color: #1f2937;
    font-family: monospace;
}

.color-row small {
    color: #7b8492;
    text-align: right;
}

.country-dialog footer {
    display: flex;
    justify-content: flex-end;
    gap: 0.55rem;
    margin-top: 0.45rem;
}

.country-drawing-status {
    position: fixed;
    top: 4rem;
    left: 50%;
    z-index: 90;
    display: grid;
    grid-template-columns: auto 1fr auto;
    gap: 0.7rem;
    align-items: center;
    min-width: min(34rem, calc(100vw - 2rem));
    padding: 0.7rem 0.85rem;
    border-radius: 0.65rem;
    box-shadow: 0 0.6rem 1.5rem rgb(15 23 42 / 18%);
    transform: translateX(-50%);
}

.drawing-color {
    width: 1rem;
    height: 1rem;
    border-radius: 50%;
    box-shadow: inset 0 0 0 1px rgb(0 0 0 / 18%);
}

.country-drawing-status div {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
}

.country-drawing-status strong {
    color: #1f2937;
    font-size: 0.82rem;
}

.country-drawing-status span {
    color: #6b7280;
    font-size: 0.72rem;
}

.country-drawing-status.has-error {
    border-color: rgb(194 65 59 / 45%);
}

.country-drawing-status.has-preview {
    border-color: rgb(0 114 178 / 35%);
}

.country-drawing-status .drawing-error {
    color: #b42318;
}

.country-drawing-status .drawing-actions {
    display: flex;
    flex-direction: row;
    gap: 0.4rem;
}
</style>
