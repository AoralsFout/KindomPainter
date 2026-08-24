<script setup lang="ts">
import { ref } from 'vue';
import { useTerrainSettingsStore } from '@/stores/terrainSettings';
import { useProjectPersistenceStore } from '@/stores/projectPersistence';
import { useProjectStore } from '@/stores/project';
import { createProjectFile, importProjectFile, projectFileErrorMessage } from '@/domain/projectFile';
import { MAP_EXPORT_RESOLUTIONS, type MapExportLayerPreset, type MapExportOptions } from '@/map/mapExport';
import { useEditorStore } from '@/stores/editor';

const emit = defineEmits<{
    exportPng: [request: { options: MapExportOptions; complete: (blob?: Blob, error?: unknown) => void }];
}>();

const terrainSettings = useTerrainSettingsStore();
const persistence = useProjectPersistenceStore();
const projectStore = useProjectStore();
const editorStore = useEditorStore();
const importInput = ref<HTMLInputElement | null>(null);
const fileStatus = ref('');
const fileError = ref('');
const pngResolution = ref('1920x1080');
const pngLayers = ref<MapExportLayerPreset>('all');
const pngStatus = ref('');
const pngError = ref('');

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

function exportPng(): void {
    const resolution = MAP_EXPORT_RESOLUTIONS.find((item) => `${item.width}x${item.height}` === pngResolution.value)!;
    pngError.value = ''; pngStatus.value = '正在导出 PNG';
    emit('exportPng', {
        options: { width: resolution.width, height: resolution.height, layers: pngLayers.value },
        complete(blob, error) {
            if (!blob || error) { pngStatus.value = ''; pngError.value = error instanceof Error ? error.message : 'PNG 导出失败'; return; }
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            anchor.href = url; anchor.download = `${projectStore.project.name}-地图.png`;
            document.body.appendChild(anchor); anchor.click(); anchor.remove();
            window.setTimeout(() => URL.revokeObjectURL(url), 0);
            pngStatus.value = `已导出 ${resolution.label} PNG`;
        },
    });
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
            <button type="button" class="top-button" :disabled="!projectStore.canUndo" :title="projectStore.undoLabel ? `撤销：${projectStore.undoLabel}` : '没有可撤销操作'" @click="projectStore.undo">撤销</button>
            <button type="button" class="top-button" :disabled="!projectStore.canRedo" :title="projectStore.redoLabel ? `重做：${projectStore.redoLabel}` : '没有可重做操作'" @click="projectStore.redo">重做</button>
            <select v-model="pngResolution" class="top-select" aria-label="PNG 分辨率">
                <option v-for="resolution in MAP_EXPORT_RESOLUTIONS" :key="resolution.label" :value="`${resolution.width}x${resolution.height}`">{{ resolution.label }}</option>
            </select>
            <select v-model="pngLayers" class="top-select" aria-label="PNG 图层">
                <option value="all">当前显示</option>
                <option value="terrain-only">纯地形</option>
            </select>
            <button type="button" class="top-button" @click="exportPng">导出 PNG</button>
            <button type="button" class="top-button help-button" title="快捷键帮助（?）" aria-label="打开快捷键帮助" @click="editorStore.setShortcutHelpOpen(true)">?</button>
            <button type="button" class="top-button" @click="editorStore.setOnboardingOpen(true)">新手引导</button>
            <input ref="importInput" class="file-input" type="file" accept=".json,.kingdom.json,application/json" aria-label="选择项目文件" @change="importProject" />
            <span v-if="fileStatus" class="file-message success" role="status">{{ fileStatus }}</span>
            <span v-if="fileError" class="file-message error" role="alert" :title="fileError">导入失败</span>
            <span v-if="pngError" class="file-message error" role="alert" :title="pngError">PNG 失败</span>
            <span v-if="pngStatus" class="file-message success" role="status">{{ pngStatus }}</span>
            <span class="save-status" :class="persistence.status" :title="persistence.error" role="status">
                {{ persistence.label }}
            </span>
            <span v-if="terrainSettings.hasChanges" class="preview-badge">预览中</span>
        </div>
        <div v-if="fileError || pngError || persistence.status === 'error'" class="error-recovery" role="alert">
            <strong>{{ fileError ? '项目导入失败' : pngError ? 'PNG 导出失败' : '自动保存不可用' }}</strong>
            <span>{{ fileError || pngError || persistence.error }}。当前编辑仍可继续；建议导出项目文件作为备份。</span>
            <button type="button" @click="exportProject">立即导出备份</button>
            <button v-if="fileError || pngError" type="button" aria-label="关闭错误提示" @click="fileError = ''; pngError = ''">×</button>
        </div>
    </header>
</template>

<style scoped>
.top-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 1vw;
    gap: .75rem;
    min-width: 0;
}

.app-title {
    margin: 0;
    display: flex;
    align-items: baseline;
    gap: 0.6vw;
    font-size: clamp(1rem, 1.1vw, 1.25rem);
    font-weight: 700;
    color: #1f2937;
}

.app-subtitle {
    font-size: clamp(.68rem, .7vw, .8rem);
    font-weight: 400;
    color: #6b7280;
}

.top-actions {
    display: flex;
    align-items: center;
    gap: 0.6vw;
    min-width: 0;
    overflow-x: auto;
    pointer-events: auto;
}

.top-button {
    padding: 0.24vw 0.55vw;
    border: 1px solid rgb(63 111 216 / 25%);
    border-radius: 0.35vw;
    color: #315cae;
    background: rgb(255 255 255 / 78%);
    font-size: clamp(.68rem, .64vw, .76rem);
    cursor: pointer;
}

.top-button:disabled { opacity: 0.45; cursor: not-allowed; }
.help-button { width: 1.65rem; padding-inline: 0; border-radius: 50%; font-weight: 800; }

.top-select {
    padding: 0.22vw 0.35vw;
    border: 1px solid rgb(63 111 216 / 20%);
    border-radius: 0.35vw;
    color: #49617f;
    background: rgb(255 255 255 / 78%);
    font-size: clamp(.68rem, .62vw, .74rem);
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
.error-recovery { position: absolute; top: 3.2rem; right: 1rem; z-index: 80; display: grid; grid-template-columns: auto minmax(12rem, 24rem) auto auto; gap: .55rem; align-items: center; padding: .6rem .7rem; border: 1px solid #e3a6a6; border-radius: .55rem; color: #7f1d1d; background: #fff7f7; box-shadow: 0 .4rem 1rem rgb(15 23 42 / 15%); font-size: .68rem; pointer-events: auto; }
.error-recovery span { color: #7c4750; line-height: 1.4; }
.error-recovery button { border: 1px solid #d7a1a1; border-radius: .35rem; padding: .25rem .45rem; color: #8f2f37; background: #fff; cursor: pointer; }

@media (max-width: 1100px) {
    .app-subtitle { display: none; }
    .top-actions { gap: .3rem; }
    .top-bar { padding-inline: .65rem; }
}
</style>
