<script setup lang="ts">
import { useTerrainSettingsStore } from '@/stores/terrainSettings';
import { useProjectPersistenceStore } from '@/stores/projectPersistence';

const terrainSettings = useTerrainSettingsStore();
const persistence = useProjectPersistenceStore();
</script>

<template>
    <header class="top-bar">
        <h1 class="app-title">
            王国绘师<span class="app-subtitle">Kingdom Painter</span>
        </h1>
        <div class="top-actions">
            <span class="save-status" :class="persistence.status" :title="persistence.error" role="status">
                {{ persistence.label }}
            </span>
            <span v-if="terrainSettings.hasChanges" class="preview-badge">预览中</span>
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
    max-width: 12vw;
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: 0.72vw;
    background: rgba(0, 0, 0, 0.06);
    padding: 0.2vw 0.5vw;
    border-radius: 0.3vw;
    color: #374151;
}

.preview-badge {
    font-size: 0.64vw;
    color: #8a5313;
    background: #fff2cc;
    border: 1px solid #e8c76a;
    border-radius: 999px;
    padding: 0.14vw 0.45vw;
}

.save-status {
    padding: 0.14vw 0.45vw;
    border-radius: 999px;
    color: #49617f;
    background: rgb(255 255 255 / 72%);
    font-size: 0.64vw;
}

.save-status.error { color: #9f2d2d; background: #fde8e8; }
.save-status.saving, .save-status.loading { color: #8a5313; background: #fff2cc; }
</style>
