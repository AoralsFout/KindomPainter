import { onMounted, onUnmounted, watch, type WatchStopHandle } from 'vue';
import { useProjectStore } from '@/stores/project';
import { useProjectPersistenceStore } from '@/stores/projectPersistence';
import { DebouncedProjectSaver, IndexedDbProjectStorage, type ProjectStorage } from '@/storage/projectStorage';

export function useProjectPersistence(storage: ProjectStorage = new IndexedDbProjectStorage()): void {
    const projectStore = useProjectStore();
    const statusStore = useProjectPersistenceStore();
    let stopWatch: WatchStopHandle | null = null;
    let saver: DebouncedProjectSaver | null = null;

    onMounted(async () => {
        statusStore.setStatus('loading');
        try {
            const recovered = await storage.load();
            if (recovered) {
                projectStore.replaceProject(recovered);
                statusStore.setStatus('recovered');
            } else statusStore.setStatus('idle');
        } catch (error) {
            statusStore.setStatus('error', error instanceof Error ? error.message : '无法访问浏览器存储');
        }
        saver = new DebouncedProjectSaver(
            storage,
            500,
            () => statusStore.setStatus('saved'),
            (error) => statusStore.setStatus('error', error instanceof Error ? error.message : '保存失败'),
        );
        stopWatch = watch(() => projectStore.project, (project) => {
            statusStore.setStatus('saving');
            saver?.schedule(project);
        }, { deep: true });
    });

    onUnmounted(() => { stopWatch?.(); void saver?.flush(); });
}
