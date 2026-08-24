<script setup lang="ts">
import { computed } from 'vue';
import { storeToRefs } from 'pinia';
import { useEditorStore } from '@/stores/editor';
import { useProjectStore } from '@/stores/project';
import { useCountryCreationStore } from '@/stores/countryCreation';
import { useTerritoryOverlayStore } from '@/stores/territoryOverlay';
import { useCountrySelectionStore } from '@/stores/countrySelection';

const editorStore = useEditorStore();
const projectStore = useProjectStore();
const countryCreation = useCountryCreationStore();
const overlayStore = useTerritoryOverlayStore();
const countrySelection = useCountrySelectionStore();
const { project, visibleEvents } = storeToRefs(projectStore);
const visible = computed(() => project.value.countries.length === 0 && visibleEvents.value.length === 0 && !editorStore.onboardingOpen);

function beginCountry(): void {
    overlayStore.cancelOverlay();
    countrySelection.clearSelection();
    editorStore.selectTool('country');
    countryCreation.beginNaming();
}
</script>

<template>
    <section v-if="visible" class="empty-world" aria-label="空世界创作入口">
        <span>空世界已准备好</span>
        <strong>从第一个国家开始书写历史</strong>
        <p>先建立领土，随后推进年份、记录变化并创建另一条世界线。</p>
        <div><button type="button" class="primary-btn" @click="beginCountry">创建第一个国家</button><button type="button" class="ghost-btn" @click="editorStore.setOnboardingOpen(true)">查看 5 步引导</button></div>
    </section>
</template>

<style scoped>
.empty-world { position: absolute; top: 35%; left: 50%; z-index: 11; display: flex; width: min(25rem, 42vw); box-sizing: border-box; flex-direction: column; gap: .45rem; padding: 1rem 1.1rem; border: 1px solid rgb(148 163 184 / 34%); border-radius: .75rem; color: #334155; background: rgb(255 255 255 / 86%); box-shadow: 0 .65rem 1.8rem rgb(15 23 42 / 15%); backdrop-filter: blur(.5rem); transform: translate(-50%, -50%); }
.empty-world > span { color: #3f6fd8; font-size: .68rem; font-weight: 700; }
.empty-world > strong { font-size: .95rem; }
.empty-world p { margin: 0; color: #64748b; font-size: .7rem; line-height: 1.5; }
.empty-world div { display: flex; gap: .45rem; margin-top: .2rem; }
</style>
