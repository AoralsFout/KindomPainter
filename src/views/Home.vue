<script setup lang="ts">
import MapCanvas from '@/components/home/MapCanvas.vue';
import TopBar from '@/components/home/TopBar.vue';
import LeftPanel from '@/components/home/LeftPanel.vue';
import RightPanel from '@/components/home/RightPanel.vue';
import EditorToolbar from '@/components/home/EditorToolbar.vue';
import CountryCreationDialog from '@/components/home/CountryCreationDialog.vue';
import TerritoryOverlayDialog from '@/components/home/TerritoryOverlayDialog.vue';
import TimelineBar from '@/components/home/TimelineBar.vue';
import MapLegend from '@/components/home/MapLegend.vue';
import ShortcutHelpDialog from '@/components/home/ShortcutHelpDialog.vue';
import OnboardingDialog from '@/components/home/OnboardingDialog.vue';
import EmptyWorldPrompt from '@/components/home/EmptyWorldPrompt.vue';
import { useTerritoryDerivedStore } from '@/stores/territoryDerived';
import { useTimelineKeyboard } from '@/composables/useTimelineKeyboard';
import { useToolKeyboard } from '@/composables/useToolKeyboard';
import { useEditorStore } from '@/stores/editor';
import { storeToRefs } from 'pinia';
import { ref } from 'vue';
import { useProjectPersistence } from '@/composables/useProjectPersistence';
import type { MapExportOptions } from '@/map/mapExport';
import { useCommandKeyboard } from '@/composables/useCommandKeyboard';
import { useShortcutHelpKeyboard } from '@/composables/useShortcutHelpKeyboard';

useTerritoryDerivedStore().start();
useTimelineKeyboard();
useToolKeyboard();
useProjectPersistence();
useCommandKeyboard();
useShortcutHelpKeyboard();
const editorStore = useEditorStore();
const { leftPanelCollapsed, rightPanelCollapsed } = storeToRefs(editorStore);
const mapCanvas = ref<InstanceType<typeof MapCanvas> | null>(null);

async function handlePngExport(request: { options: MapExportOptions; complete: (blob?: Blob, error?: unknown) => void }): Promise<void> {
    try { request.complete(await mapCanvas.value?.exportPng(request.options)); }
    catch (error) { request.complete(undefined, error); }
}
</script>

<template>
    <div class="home-container">
        <!-- 三维地图画布(最底层) -->
        <MapCanvas ref="mapCanvas" class="home-canvas" />
        <MapLegend />
        <EmptyWorldPrompt />

        <!-- 编辑器覆盖层:上 = 标题栏,中 = 左右面板,下 = 工具栏 -->
        <div class="home-userinterface">
            <TopBar class="ui-top" @export-png="handlePngExport" />
            <div class="ui-mid" :class="{ 'left-collapsed': leftPanelCollapsed, 'right-collapsed': rightPanelCollapsed }">
                <div class="panel-slot ui-left" :class="{ collapsed: leftPanelCollapsed }" :aria-hidden="leftPanelCollapsed">
                    <LeftPanel class="side-panel" />
                </div>
                <div class="ui-center"></div>
                <div class="panel-slot ui-right" :class="{ collapsed: rightPanelCollapsed }" :aria-hidden="rightPanelCollapsed">
                    <RightPanel class="side-panel" />
                </div>
            </div>
            <EditorToolbar class="ui-bottom" />
            <button class="panel-toggle left-toggle" :class="{ collapsed: leftPanelCollapsed }" type="button" :aria-label="leftPanelCollapsed ? '展开左栏' : '收起左栏'" :title="leftPanelCollapsed ? '展开左栏' : '收起左栏'" @click="editorStore.toggleLeftPanel">{{ leftPanelCollapsed ? '›' : '‹' }}</button>
            <button class="panel-toggle right-toggle" :class="{ collapsed: rightPanelCollapsed }" type="button" :aria-label="rightPanelCollapsed ? '展开右栏' : '收起右栏'" :title="rightPanelCollapsed ? '展开右栏' : '收起右栏'" @click="editorStore.toggleRightPanel">{{ rightPanelCollapsed ? '‹' : '›' }}</button>
        </div>

        <CountryCreationDialog />
        <TerritoryOverlayDialog />
        <TimelineBar />
        <ShortcutHelpDialog />
        <OnboardingDialog />
    </div>
</template>

<style scoped>
.home-container {
    --side-panel-width: clamp(15rem, 20vw, 22rem);
    --top-bar-height: clamp(3.25rem, 4vw, 4rem);
    --toolbar-height: clamp(4.5rem, 5vw, 5.5rem);
    position: relative;
    height: 100vh;
    width: 100vw;
    overflow: hidden;
}

.home-canvas {
    position: absolute;
    inset: 0;
}

/* 覆盖层:整页网格布局。自身不拦截鼠标,事件穿透到画布,仅面板区域接收 */
.home-userinterface {
    position: absolute;
    inset: 0;
    display: grid;
    grid-template-rows: var(--top-bar-height) 1fr var(--toolbar-height);
    pointer-events: none;
    user-select: none;
}

.ui-mid {
    display: grid;
    grid-template-columns: var(--side-panel-width) minmax(0, 1fr) var(--side-panel-width);
    min-height: 0;
    transition: grid-template-columns .24s cubic-bezier(.4, 0, .2, 1);
}

.ui-mid.left-collapsed { grid-template-columns: 0 minmax(0, 1fr) var(--side-panel-width); }
.ui-mid.right-collapsed { grid-template-columns: var(--side-panel-width) minmax(0, 1fr) 0; }
.ui-mid.left-collapsed.right-collapsed { grid-template-columns: 0 minmax(0, 1fr) 0; }

.ui-center {
    grid-column: 2;
    min-width: 0;
}

.panel-slot {
    display: flex;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
}

.ui-left {
    grid-column: 1;
    justify-content: flex-start;
}

.ui-right {
    grid-column: 3;
    justify-content: flex-end;
}

.side-panel {
    width: var(--side-panel-width);
    height: 100%;
    flex: none;
    box-sizing: border-box;
    opacity: 1;
    transform: translateX(0);
    transition: opacity .18s ease, transform .24s cubic-bezier(.4, 0, .2, 1), visibility 0s;
}

.panel-slot.collapsed {
    pointer-events: none;
}

.ui-left.collapsed .side-panel {
    visibility: hidden;
    opacity: 0;
    transform: translateX(-100%);
    transition: opacity .18s ease, transform .24s cubic-bezier(.4, 0, .2, 1), visibility 0s .24s;
}

.ui-right.collapsed .side-panel {
    visibility: hidden;
    opacity: 0;
    transform: translateX(100%);
    transition: opacity .18s ease, transform .24s cubic-bezier(.4, 0, .2, 1), visibility 0s .24s;
}

/* 面板区域重新接收鼠标事件 */
.ui-left,
.ui-right {
    pointer-events: auto;
}

.ui-top,
.ui-bottom {
    pointer-events: none;
}

.panel-toggle {
    position: fixed;
    top: 50%;
    z-index: 30;
    width: 1.5rem;
    height: 3rem;
    border: 1px solid rgb(100 116 139 / 35%);
    color: #315cae;
    background: rgb(255 255 255 / 92%);
    box-shadow: 0 .2rem .6rem rgb(15 23 42 / 14%);
    pointer-events: auto;
    cursor: pointer;
    transform: translateY(-50%);
    transition: left .24s cubic-bezier(.4, 0, .2, 1), right .24s cubic-bezier(.4, 0, .2, 1), background .15s ease;
}
.left-toggle { left: var(--side-panel-width); border-radius: 0 .4rem .4rem 0; }
.left-toggle.collapsed { left: 0; }
.right-toggle { right: var(--side-panel-width); border-radius: .4rem 0 0 .4rem; }
.right-toggle.collapsed { right: 0; }

@media (max-width: 900px) {
    .home-container { --side-panel-width: 14rem; }
}
</style>
