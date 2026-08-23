<script setup lang="ts">
import MapCanvas from '@/components/home/MapCanvas.vue';
import TopBar from '@/components/home/TopBar.vue';
import LeftPanel from '@/components/home/LeftPanel.vue';
import RightPanel from '@/components/home/RightPanel.vue';
import EditorToolbar from '@/components/home/EditorToolbar.vue';
import CountryCreationDialog from '@/components/home/CountryCreationDialog.vue';
import TerritoryOverlayDialog from '@/components/home/TerritoryOverlayDialog.vue';
import TimelineBar from '@/components/home/TimelineBar.vue';
import { useTerritoryDerivedStore } from '@/stores/territoryDerived';
import { useTimelineKeyboard } from '@/composables/useTimelineKeyboard';
import { useToolKeyboard } from '@/composables/useToolKeyboard';
import { useEditorStore } from '@/stores/editor';
import { storeToRefs } from 'pinia';

useTerritoryDerivedStore().start();
useTimelineKeyboard();
useToolKeyboard();
const editorStore = useEditorStore();
const { leftPanelCollapsed, rightPanelCollapsed } = storeToRefs(editorStore);
</script>

<template>
    <div class="home-container">
        <!-- 三维地图画布(最底层) -->
        <MapCanvas class="home-canvas" />

        <!-- 编辑器覆盖层:上 = 标题栏,中 = 左右面板,下 = 工具栏 -->
        <div class="home-userinterface">
            <TopBar class="ui-top" />
            <div class="ui-mid" :class="{ 'left-collapsed': leftPanelCollapsed, 'right-collapsed': rightPanelCollapsed }">
                <LeftPanel v-show="!leftPanelCollapsed" class="ui-left" />
                <div class="ui-center"></div>
                <RightPanel v-show="!rightPanelCollapsed" class="ui-right" />
            </div>
            <EditorToolbar class="ui-bottom" />
            <button class="panel-toggle left-toggle" :class="{ collapsed: leftPanelCollapsed }" type="button" :title="leftPanelCollapsed ? '展开左栏' : '收起左栏'" @click="editorStore.toggleLeftPanel">{{ leftPanelCollapsed ? '›' : '‹' }}</button>
            <button class="panel-toggle right-toggle" :class="{ collapsed: rightPanelCollapsed }" type="button" :title="rightPanelCollapsed ? '展开右栏' : '收起右栏'" @click="editorStore.toggleRightPanel">{{ rightPanelCollapsed ? '‹' : '›' }}</button>
        </div>

        <CountryCreationDialog />
        <TerritoryOverlayDialog />
        <TimelineBar />
    </div>
</template>

<style scoped>
.home-container {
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
    grid-template-rows: 3vw 1fr 4.5vw;
    pointer-events: none;
    user-select: none;
}

.ui-mid {
    display: grid;
    grid-template-columns: 20vw auto 20vw;
    min-height: 0;
}

.ui-mid.left-collapsed { grid-template-columns: 0 auto 20vw; }
.ui-mid.right-collapsed { grid-template-columns: 20vw auto 0; }
.ui-mid.left-collapsed.right-collapsed { grid-template-columns: 0 auto 0; }

.ui-center {
    min-width: 0;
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

.ui-left {
    min-height: 0;
}

.ui-right {
    min-height: 0;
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
}
.left-toggle { left: 20vw; border-radius: 0 .4rem .4rem 0; }
.left-toggle.collapsed { left: 0; }
.right-toggle { right: 20vw; border-radius: .4rem 0 0 .4rem; }
.right-toggle.collapsed { right: 0; }
</style>
