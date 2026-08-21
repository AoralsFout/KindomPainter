<script setup lang="ts">
import MapCanvas from '@/components/home/MapCanvas.vue';
import TopBar from '@/components/home/TopBar.vue';
import LeftPanel from '@/components/home/LeftPanel.vue';
import RightPanel from '@/components/home/RightPanel.vue';
import EditorToolbar from '@/components/home/EditorToolbar.vue';
</script>

<template>
    <div class="home-container">
        <!-- 三维地图画布(最底层) -->
        <MapCanvas class="home-canvas" />

        <!-- 编辑器覆盖层:上 = 标题栏,中 = 左右面板,下 = 工具栏 -->
        <div class="home-userinterface">
            <TopBar class="ui-top" />
            <div class="ui-mid">
                <LeftPanel class="ui-left" />
                <div class="ui-center"></div>
                <RightPanel class="ui-right" />
            </div>
            <EditorToolbar class="ui-bottom" />
        </div>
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
}

.ui-mid {
    display: grid;
    grid-template-columns: 20vw auto 20vw;
    min-height: 0;
}

.ui-center {
    min-width: 0;
}

/* 面板区域重新接收鼠标事件 */
.ui-top,
.ui-left,
.ui-right,
.ui-bottom {
    pointer-events: auto;
}

.ui-left {
    border-right: 1px solid rgba(0, 0, 0, 0.08);
    min-height: 0;
}

.ui-right {
    border-left: 1px solid rgba(0, 0, 0, 0.08);
    min-height: 0;
}

.ui-top {
    border-bottom: 1px solid rgba(0, 0, 0, 0.08);
}

.ui-bottom {
    border-top: 1px solid rgba(0, 0, 0, 0.08);
}
</style>
