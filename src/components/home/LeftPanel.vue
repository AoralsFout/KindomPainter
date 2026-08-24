<script setup lang="ts">
import { computed, ref } from 'vue';
import { storeToRefs } from 'pinia';
import { useEditorStore } from '@/stores/editor';
import { useProjectStore } from '@/stores/project';
import { useCountryCreationStore } from '@/stores/countryCreation';
import { useCountrySelectionStore } from '@/stores/countrySelection';
import { useTerritoryOverlayStore } from '@/stores/territoryOverlay';
import { UNCLAIMED_COUNTRY_ID } from '@/domain/identity';
import { sortTimelineEvents } from '@/domain/timeline';
import { useCountryNamesAtCursor } from '@/composables/useCountryNamesAtCursor';
import { countOwnAndInheritedEvents } from '@/domain/branchVisibility';
import { countryMatchesQuery, eventMatchesQuery } from '@/domain/catalogFilter';

const editorStore = useEditorStore();
const projectStore = useProjectStore();
const countryCreationStore = useCountryCreationStore();
const countrySelectionStore = useCountrySelectionStore();
const overlayStore = useTerritoryOverlayStore();
const { project, activeBranchId, activeBranch, visibleEvents, currentDate, currentEventId } = storeToRefs(projectStore);
const { selectedCountryId } = storeToRefs(countrySelectionStore);
const timelineEvents = computed(() => sortTimelineEvents(visibleEvents.value));
const countryNames = useCountryNamesAtCursor();
const countryQuery = ref('');
const eventQuery = ref('');
const filteredCountries = computed(() => project.value.countries.filter((country) => countryMatchesQuery(
    country,
    countryNames.value.get(country.id) ?? country.name,
    countryQuery.value,
)));
const activeCountries = computed(() => filteredCountries.value.filter((country) => !country.archived));
const archivedCountries = computed(() => filteredCountries.value.filter((country) => country.archived));
const filteredTimelineEvents = computed(() => timelineEvents.value.filter((event) => (
    eventMatchesQuery(event, eventQuery.value)
)));
type LeftPanelTab = 'world' | 'history';
const activeTab = ref<LeftPanelTab>('world');
const branchFormMode = ref<'create' | 'rename' | null>(null);
const branchNameDraft = ref('');
const branchFormError = ref('');
const branchForkLabel = computed(() => {
    const event = visibleEvents.value.find((item) => item.id === currentEventId.value);
    return event ? `${event.at.year} 年 · ${event.title}之后` : `${currentDate.value.year} 年末`;
});

function beginCountryCreation(): void {
    overlayStore.cancelOverlay();
    countrySelectionStore.clearSelection();
    editorStore.selectTool('country');
    countryCreationStore.beginNaming();
}

function beginUnclaimedOverlay(): void {
    countryCreationStore.cancelCreation();
    countrySelectionStore.clearSelection();
    editorStore.selectTool('country');
    overlayStore.beginOverlay(UNCLAIMED_COUNTRY_ID);
}

function selectCountry(countryId: string): void {
    countrySelectionStore.selectCountry(countryId);
    editorStore.selectTool('cursor');
    editorStore.openRightPanelTab('inspector');
}

function jumpToEvent(eventId: string): void {
    projectStore.pauseTimeline();
    projectStore.jumpToEvent(eventId);
}

function branchEventCount(branchId: string): number {
    return countOwnAndInheritedEvents(project.value, branchId).total;
}

function beginCreateBranch(): void {
    branchFormMode.value = 'create';
    branchNameDraft.value = `${activeBranch.value?.name ?? '世界线'}分支`;
    branchFormError.value = '';
}

function beginRenameBranch(): void {
    if (!activeBranch.value) return;
    branchFormMode.value = 'rename';
    branchNameDraft.value = activeBranch.value.name;
    branchFormError.value = '';
}

function closeBranchForm(): void {
    branchFormMode.value = null;
    branchFormError.value = '';
}

function submitBranchForm(): void {
    try {
        if (branchFormMode.value === 'create') projectStore.createBranchFromCursor(branchNameDraft.value);
        else if (branchFormMode.value === 'rename') projectStore.renameActiveBranch(branchNameDraft.value);
        closeBranchForm();
    } catch (error) {
        branchFormError.value = error instanceof Error ? error.message : '世界线操作失败';
    }
}
</script>

<template>
    <aside class="left-panel panel">
        <nav class="panel-tabs" aria-label="左侧面板" role="tablist">
            <button type="button" role="tab" :aria-selected="activeTab === 'world'" :class="{ active: activeTab === 'world' }" @click="activeTab = 'world'">
                世界
            </button>
            <button type="button" role="tab" :aria-selected="activeTab === 'history'" :class="{ active: activeTab === 'history' }" @click="activeTab = 'history'">
                历史 <span class="tab-count">{{ timelineEvents.length }}</span>
            </button>
        </nav>

        <div v-if="activeTab === 'world'" class="panel-page world-page">
            <header class="panel-header">
                <h2>世界</h2>
                <span class="year-label">{{ currentDate.year }} 年</span>
            </header>

            <section class="world-card">
                <span class="section-caption">当前项目</span>
                <strong class="project-name">{{ project.name }}</strong>
            </section>

            <section class="tree-section">
                <div class="section-title-row">
                    <h3>世界线</h3>
                    <button class="section-action" type="button" @click="beginCreateBranch">+ 分支</button>
                </div>
                <label v-if="project.countries.length > 0" class="catalog-search">
                    <input v-model="countryQuery" type="search" placeholder="搜索国家名称或备注" aria-label="筛选国家" />
                    <small>{{ filteredCountries.length }}/{{ project.countries.length }}</small>
                </label>
                <button v-for="branch in project.branches" :key="branch.id" type="button" class="tree-item"
                    :class="{ active: branch.id === activeBranchId }" @click="projectStore.selectBranch(branch.id)">
                    <span class="branch-dot"></span>
                    <span>{{ branch.name }}</span>
                    <small>{{ branchEventCount(branch.id) }} 个事件</small>
                </button>
                <button class="branch-rename-action" type="button" @click="beginRenameBranch">
                    重命名当前世界线
                </button>
                <form v-if="branchFormMode" class="branch-form" @submit.prevent="submitBranchForm">
                    <strong>{{ branchFormMode === 'create' ? '创建分支世界线' : '重命名世界线' }}</strong>
                    <p v-if="branchFormMode === 'create'">从 {{ branchForkLabel }} 分叉；原世界线不会改变。</p>
                    <label>
                        <span>世界线名称</span>
                        <input v-model="branchNameDraft" maxlength="80" autocomplete="off" aria-label="世界线名称" @keydown.esc.prevent="closeBranchForm" />
                    </label>
                    <p v-if="branchFormError" class="branch-error" role="alert">{{ branchFormError }}</p>
                    <div class="branch-form-actions">
                        <button class="primary-btn" type="submit">{{ branchFormMode === 'create' ? '创建并切换' : '保存名称' }}</button>
                        <button class="ghost-btn" type="button" @click="closeBranchForm">取消</button>
                    </div>
                </form>
            </section>

            <section class="tree-section country-section">
                <div class="section-title-row">
                    <h3>国家</h3>
                    <button
                        class="section-action"
                        type="button"
                        :disabled="countryCreationStore.isActive"
                        @click="beginCountryCreation"
                    >
                        + 新建
                    </button>
                </div>
                <div v-if="project.countries.length === 0" class="empty-tip compact">
                    <p class="tip-main">尚未创建国家</p>
                    <p class="tip-sub">国家会在首次领土覆盖确认后出现在这里</p>
                    <button
                        class="primary-btn"
                        type="button"
                        :disabled="countryCreationStore.isActive"
                        @click="beginCountryCreation"
                    >
                        {{ countryCreationStore.isActive ? '正在创建国家' : '准备创建第一个国家' }}
                    </button>
                </div>
                <template v-else>
                    <button
                        type="button"
                        class="tree-item unclaimed-item"
                        :disabled="countryCreationStore.isActive || overlayStore.phase !== 'idle'"
                        @click="beginUnclaimedOverlay"
                    >
                        <span class="country-dot unclaimed-dot"></span>
                        <span>无主之地</span>
                        <small>圈选放弃</small>
                    </button>
                    <p v-if="activeCountries.length === 0" class="archived-only-tip">
                        {{ countryQuery ? '没有匹配的活跃国家' : '没有活跃国家；可从归档区恢复' }}
                    </p>
                    <button
                        v-for="country in activeCountries"
                        :key="country.id"
                        type="button"
                        class="tree-item"
                        :class="{ active: country.id === selectedCountryId }"
                        :disabled="countryCreationStore.isActive"
                        :aria-pressed="country.id === selectedCountryId"
                        @click="selectCountry(country.id)"
                    >
                        <span class="country-dot" :style="{ backgroundColor: country.color }"></span>
                        <span>{{ countryNames.get(country.id) }}</span>
                    </button>
                    <details v-if="archivedCountries.length > 0" class="archived-section" open>
                        <summary>已归档（{{ archivedCountries.length }}）</summary>
                        <button
                            v-for="country in archivedCountries"
                            :key="country.id"
                            type="button"
                            class="tree-item archived-item"
                            :class="{ active: country.id === selectedCountryId }"
                            :disabled="countryCreationStore.isActive"
                            :aria-pressed="country.id === selectedCountryId"
                            @click="selectCountry(country.id)"
                        >
                            <span class="country-dot" :style="{ backgroundColor: country.color }"></span>
                            <span>{{ countryNames.get(country.id) }}</span>
                            <small>已归档</small>
                        </button>
                    </details>
                </template>
            </section>
        </div>

        <div v-else class="panel-page history-page">
            <header class="panel-header">
                <h2>历史事件</h2>
                <span class="year-label">{{ timelineEvents.length }} 项</span>
            </header>
            <label class="catalog-search">
                <input v-model="eventQuery" type="search" placeholder="搜索标题、描述、标签或年份" aria-label="筛选历史事件" />
                <small>{{ filteredTimelineEvents.length }}/{{ timelineEvents.length }}</small>
            </label>
            <div class="event-scroll" tabindex="0" aria-label="历史事件列表">
                <p v-if="timelineEvents.length === 0" class="archived-only-tip">尚无历史事件</p>
                <p v-else-if="filteredTimelineEvents.length === 0" class="archived-only-tip">没有匹配的历史事件</p>
                <button
                    v-for="event in filteredTimelineEvents"
                    :key="event.id"
                    type="button"
                    class="tree-item event-item"
                    :class="{ active: event.id === currentEventId }"
                    @click="jumpToEvent(event.id)"
                >
                    <span class="event-year">{{ Math.max(0, event.at.year) }}</span>
                    <span>{{ event.revision ? `[修订] ${event.title}` : event.title }}</span>
                </button>
            </div>
        </div>
    </aside>
</template>

<style scoped>
.left-panel {
    display: flex;
    flex-direction: column;
    gap: 0.7vw;
    padding: 0.8vw 1vw 1vw;
    overflow: hidden;
    border-radius: 0 0.6vw 0.6vw 0;
}

.panel-tabs {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 0.25vw;
    flex: none;
}

.panel-tabs button {
    padding: 0.38vw 0.2vw;
    border: 1px solid transparent;
    border-radius: 0.4vw;
    color: #6b7280;
    background: transparent;
    font-size: 0.68vw;
    cursor: pointer;
}

.panel-tabs button.active {
    color: #244f9d;
    border-color: rgb(63 111 216 / 22%);
    background: rgb(63 111 216 / 9%);
}

.tab-count {
    display: inline-grid;
    min-width: 1.1vw;
    height: 1.1vw;
    margin-left: 0.2vw;
    place-items: center;
    border-radius: 999px;
    color: #52647c;
    background: rgb(100 116 139 / 12%);
    font-size: 0.58vw;
}

.panel-page {
    display: flex;
    min-height: 0;
    flex: 1;
    flex-direction: column;
    gap: 0.9vw;
}

.world-page,
.event-scroll {
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-color: rgb(100 116 139 / 45%) transparent;
    scrollbar-width: thin;
}

.catalog-search {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 0.4vw;
    align-items: center;
}

.catalog-search input {
    min-width: 0;
    padding: 0.42vw 0.5vw;
    border: 1px solid #cbd5e1;
    border-radius: 0.4vw;
    color: #1f2937;
    background: rgb(255 255 255 / 86%);
    font-size: 0.68vw;
}

.catalog-search small { color: #7b8492; font-size: 0.6vw; font-variant-numeric: tabular-nums; }

.event-scroll {
    display: flex;
    min-height: 0;
    flex: 1;
    flex-direction: column;
    gap: 0.4vw;
    padding-right: 0.2vw;
}

.world-page::-webkit-scrollbar,
.event-scroll::-webkit-scrollbar { width: 0.45rem; }
.world-page::-webkit-scrollbar-thumb,
.event-scroll::-webkit-scrollbar-thumb {
    border-radius: 999px;
    background: rgb(100 116 139 / 45%);
}

.year-label,
.section-caption {
    font-size: 0.68vw;
    color: #6b7280;
}

.world-card {
    display: flex;
    flex-direction: column;
    gap: 0.25vw;
    padding: 0.7vw;
    border: 1px solid rgba(0, 0, 0, 0.08);
    border-radius: 0.6vw;
    background: rgba(255, 255, 255, 0.75);
}

.project-name {
    color: #1f2937;
    font-size: 0.9vw;
}

.tree-section {
    display: flex;
    flex-direction: column;
    gap: 0.4vw;
}

.tree-section h3 {
    margin: 0;
    font-size: 0.72vw;
    color: #6b7280;
    font-weight: 600;
}

.section-title-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
}

.section-action {
    padding: 0;
    border: 0;
    color: #3f6fd8;
    background: transparent;
    font-size: 0.68vw;
    cursor: pointer;
}

.section-action:disabled {
    color: #9ca3af;
    cursor: default;
}

.branch-rename-action {
    align-self: flex-start;
    padding: 0;
    border: 0;
    color: #64748b;
    background: transparent;
    font-size: 0.62vw;
    cursor: pointer;
}

.branch-form {
    display: flex;
    flex-direction: column;
    gap: 0.45vw;
    padding: 0.65vw;
    border: 1px solid rgb(63 111 216 / 24%);
    border-radius: 0.5vw;
    color: #374151;
    background: rgb(255 255 255 / 76%);
}

.branch-form strong { color: #244f9d; font-size: 0.72vw; }
.branch-form p { margin: 0; color: #6b7280; font-size: 0.62vw; line-height: 1.45; }
.branch-form label { display: flex; flex-direction: column; gap: 0.25vw; font-size: 0.62vw; }
.branch-form input {
    width: 100%;
    box-sizing: border-box;
    padding: 0.38vw 0.45vw;
    border: 1px solid #cbd5e1;
    border-radius: 0.35vw;
    font-size: 0.68vw;
}
.branch-form .branch-error { color: #9f2d2d; }
.branch-form-actions { display: flex; gap: 0.35vw; }

.tree-item {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 0.5vw;
    width: 100%;
    border: 1px solid transparent;
    border-radius: 0.45vw;
    background: transparent;
    padding: 0.45vw 0.55vw;
    color: #374151;
    font-size: 0.74vw;
    text-align: left;
    cursor: pointer;
}

.tree-item:hover,
.tree-item.active {
    background: rgba(63, 111, 216, 0.09);
    border-color: rgba(63, 111, 216, 0.2);
}

.tree-item:disabled {
    opacity: 0.55;
    cursor: default;
}

.tree-item small {
    color: #8a94a3;
    font-size: 0.62vw;
}

.branch-dot,
.country-dot {
    width: 0.55vw;
    height: 0.55vw;
    border-radius: 50%;
    flex: none;
}

.branch-dot {
    border: 2px solid #3f6fd8;
    background: #ffffff;
}

.country-dot {
    box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.15);
}

.country-section {
    min-height: 0;
}

.archived-only-tip {
    margin: 0;
    padding: 0.45vw 0.55vw;
    color: #7b8492;
    font-size: 0.64vw;
    line-height: 1.45;
}

.archived-section {
    border-top: 1px solid rgb(0 0 0 / 8%);
    padding-top: 0.45vw;
}

.archived-section summary {
    margin-bottom: 0.35vw;
    color: #6b7280;
    font-size: 0.66vw;
    cursor: pointer;
}

.archived-item {
    opacity: 0.72;
}

.unclaimed-dot {
    background: repeating-linear-gradient(135deg, #9ca3af 0 2px, #e5e7eb 2px 4px);
}

.archived-item.active {
    opacity: 1;
}

.event-item {
    grid-template-columns: 2.5vw 1fr;
}

.event-year {
    color: #3f6fd8;
    font-size: 0.64vw;
    font-variant-numeric: tabular-nums;
}

.empty-tip.compact {
    padding: 0.8vw 0.5vw;
    border: 1px dashed rgba(0, 0, 0, 0.14);
    border-radius: 0.55vw;
}

.empty-tip .primary-btn {
    margin-top: 0.7vw;
}

.empty-tip .primary-btn:disabled {
    opacity: 0.55;
    cursor: default;
}
</style>
