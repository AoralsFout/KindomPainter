<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { ONBOARDING_STEPS, shouldAutoOpenOnboarding } from '@/domain/onboarding';
import { useEditorStore } from '@/stores/editor';
import { useProjectStore } from '@/stores/project';
import { useProjectPersistenceStore } from '@/stores/projectPersistence';
import { useCountryCreationStore } from '@/stores/countryCreation';
import { useTerritoryOverlayStore } from '@/stores/territoryOverlay';
import { useCountrySelectionStore } from '@/stores/countrySelection';

const DISMISSED_KEY = 'kingdom-painter:onboarding-dismissed-v1';
const editorStore = useEditorStore();
const projectStore = useProjectStore();
const persistence = useProjectPersistenceStore();
const countryCreation = useCountryCreationStore();
const overlayStore = useTerritoryOverlayStore();
const countrySelection = useCountrySelectionStore();
const { onboardingOpen } = storeToRefs(editorStore);
const stepIndex = ref(0);
const primaryButton = ref<HTMLButtonElement | null>(null);
const currentStep = computed(() => ONBOARDING_STEPS[stepIndex.value]!);

function dismissed(): boolean {
    try { return window.localStorage.getItem(DISMISSED_KEY) === '1'; }
    catch { return false; }
}

function rememberDismissal(): void {
    try { window.localStorage.setItem(DISMISSED_KEY, '1'); } catch { /* 浏览器禁用存储时仅本次关闭 */ }
}

function close(): void {
    rememberDismissal();
    editorStore.setOnboardingOpen(false);
}

function advance(): void {
    if (stepIndex.value < ONBOARDING_STEPS.length - 1) stepIndex.value++;
    else startCreating();
}

function startCreating(): void {
    close();
    overlayStore.cancelOverlay();
    countrySelection.clearSelection();
    editorStore.selectTool('country');
    countryCreation.beginNaming();
}

watch(onboardingOpen, async (open) => {
    if (!open) return;
    stepIndex.value = 0;
    await nextTick();
    primaryButton.value?.focus();
});

onMounted(() => {
    watch(
        () => [persistence.status, projectStore.project.countries.length, projectStore.visibleEvents.length] as const,
        ([status, countryCount, eventCount]) => {
            if (shouldAutoOpenOnboarding({
                persistenceStatus: status,
                countryCount,
                eventCount,
                dismissed: dismissed(),
            })) editorStore.setOnboardingOpen(true);
        },
        { immediate: true },
    );
});
</script>

<template>
    <Teleport to="body">
        <div v-if="onboardingOpen" class="guide-backdrop" @click.self="close">
            <section class="guide-dialog" role="dialog" aria-modal="true" aria-labelledby="guide-title">
                <header>
                    <span>新手引导 · {{ stepIndex + 1 }}/{{ ONBOARDING_STEPS.length }}</span>
                    <button type="button" aria-label="稍后再看新手引导" @click="close">×</button>
                </header>
                <ol class="guide-progress" aria-label="引导进度">
                    <li v-for="(_, index) in ONBOARDING_STEPS" :key="index" :class="{ active: index === stepIndex, complete: index < stepIndex }"></li>
                </ol>
                <h2 id="guide-title">{{ currentStep.title }}</h2>
                <p>{{ currentStep.description }}</p>
                <div class="guide-action"><strong>本步目标</strong><span>{{ currentStep.action }}</span></div>
                <footer>
                    <button type="button" class="ghost-btn" :disabled="stepIndex === 0" @click="stepIndex--">上一步</button>
                    <button ref="primaryButton" type="button" class="primary-btn" @click="advance">
                        {{ stepIndex === ONBOARDING_STEPS.length - 1 ? '开始创建国家' : '下一步' }}
                    </button>
                </footer>
            </section>
        </div>
    </Teleport>
</template>

<style scoped>
.guide-backdrop { position: fixed; inset: 0; z-index: 990; display: grid; place-items: center; padding: 1.5rem; background: rgb(15 23 42 / 46%); backdrop-filter: blur(.2rem); }
.guide-dialog { width: min(32rem, calc(100vw - 3rem)); box-sizing: border-box; padding: 1.35rem; border: 1px solid rgb(148 163 184 / 48%); border-radius: .9rem; color: #1f2937; background: #f8fafc; box-shadow: 0 1.5rem 4rem rgb(15 23 42 / 30%); }
.guide-dialog header { display: flex; justify-content: space-between; align-items: center; color: #3f6fd8; font-size: .72rem; font-weight: 700; }
.guide-dialog header button { width: 2rem; height: 2rem; border: 1px solid #cbd5e1; border-radius: .45rem; color: #475569; background: #fff; font-size: 1.15rem; cursor: pointer; }
.guide-progress { display: grid; grid-template-columns: repeat(5, 1fr); gap: .35rem; margin: .8rem 0 1rem; padding: 0; list-style: none; }
.guide-progress li { height: .3rem; border-radius: 999px; background: #dbe3ef; }
.guide-progress li.active, .guide-progress li.complete { background: #3f6fd8; }
.guide-dialog h2 { margin: 0; font-size: 1.25rem; }
.guide-dialog > p { min-height: 3.2rem; margin: .6rem 0; color: #526174; font-size: .78rem; line-height: 1.65; }
.guide-action { display: flex; flex-direction: column; gap: .25rem; padding: .75rem; border-radius: .55rem; color: #315cae; background: #eaf0fb; font-size: .72rem; }
.guide-action span { color: #49617f; }
.guide-dialog footer { display: flex; justify-content: flex-end; gap: .5rem; margin-top: 1rem; }
.guide-dialog footer button:disabled { opacity: .45; cursor: default; }
</style>
