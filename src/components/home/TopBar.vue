<script setup lang="ts">
import { ref } from 'vue';
import { useTerrainSettingsStore } from '@/stores/terrainSettings';
import { useProjectPersistenceStore } from '@/stores/projectPersistence';
import { useProjectStore } from '@/stores/project';
import { createProjectFile, importProjectFile, projectFileErrorMessage } from '@/domain/projectFile';

const terrainSettings = useTerrainSettingsStore();
const persistence = useProjectPersistenceStore();
const projectStore = useProjectStore();
const importInput = ref<HTMLInputElement | null>(null);
const fileStatus = ref('');
const fileError = ref('');

function exportProject(): void {
    try {
        const file = createProjectFile(projectStore.project);
        const url = URL.createObjectURL(new Blob([file.content], { type: 'application/json;charset=utf-8' }));
        const anchor = document.createElement('a');
        anchor.href = url; anchor.download = file.fileName;
        document.body.appendChild(anchor); anchor.click(); anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 0);
        fileError.value = ''; fileStatus.value = `已导出 ${file.fileName}`;
    } catch (error) {
        fileStatus.value = ''; fileError.value = projectFileErrorMessage(error);
    }
}

async function importProject(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
        const nextProject = importProjectFile(await file.text());
        projectStore.replaceProject(nextProject);
        fileError.value = ''; fileStatus.value = `已导入 ${file.name}`;
    } catch (error) {
        fileStatus.value = ''; fileError.value = projectFileErrorMessage(error);
    } finally {
        input.value = '';
    }
}
</script>

<template>
    <header class="top-bar">
        <h1 class="app-title">
            王国绘师<span class="app-subtitle">Kingdom Painter</span>
        </h1>
        <div class="top-actions">
            <button type="button" class="top-button" @click="exportProject">导出项目</button>
            <button type="button" class="top-button" @click="importInput?.click()">导入项目</button>
            <input ref="importInput" class="file-input" type="file" accept=".json,.kingdom.json,application/json" aria-label="选择项目文件" @change="importProject" />
            <span v-if="fileStatus" class="file-message success" role="status">{{ fileStatus }}</span>
            <span v-if="fileError" class="file-message error" role="alert" :title="fileError">导入失败</span>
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
    pointer-events: auto;
}

.top-button {
    padding: 0.24vw 0.55vw;
    border: 1px solid rgb(63 111 216 / 25%);
    border-radius: 0.35vw;
    color: #315cae;
    background: rgb(255 255 255 / 78%);
    font-size: 0.64vw;
    cursor: pointer;
}

.file-input { display: none; }
.file-message { max-width: 12vw; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.62vw; }
.file-message.success { color: #246b45; }
.file-message.error { color: #9f2d2d; }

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
