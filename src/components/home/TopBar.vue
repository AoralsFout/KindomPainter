<script setup lang="ts">
import { computed } from 'vue';
import { useProjectStore } from '@/stores/project';

const projectStore = useProjectStore();
const seed = computed(() => projectStore.project.terrain.seed);

const randomizeSeed = () => {
    projectStore.replaceTerrainConfig({
        ...projectStore.project.terrain,
        seed: String(Math.floor(Math.random() * 1_000_000_000)),
    });
};
</script>

<template>
    <header class="top-bar">
        <h1 class="app-title">
            王国绘师<span class="app-subtitle">Kingdom Painter</span>
        </h1>
        <div class="top-actions">
            <span class="seed-label">种子</span>
            <code class="seed-value">{{ seed }}</code>
            <button class="ghost-btn" @click="randomizeSeed">重新生成地图</button>
        </div>
    </header>
</template>

<style scoped>
.top-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 1vw;
}

.app-title {
    margin: 0;
    display: flex;
    align-items: baseline;
    gap: 0.6vw;
    font-size: 1.1vw;
    font-weight: 700;
    color: #1f2937;
}

.app-subtitle {
    font-size: 0.7vw;
    font-weight: 400;
    color: #6b7280;
}

.top-actions {
    display: flex;
    align-items: center;
    gap: 0.6vw;
}

.seed-label {
    font-size: 0.72vw;
    color: #6b7280;
}

.seed-value {
    font-size: 0.72vw;
    background: rgba(0, 0, 0, 0.06);
    padding: 0.2vw 0.5vw;
    border-radius: 0.3vw;
    color: #374151;
}
</style>
