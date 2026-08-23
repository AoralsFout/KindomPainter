import { defineStore } from 'pinia';
import { computed, ref } from 'vue';

export type PersistenceStatus = 'loading' | 'idle' | 'saving' | 'saved' | 'recovered' | 'error';

export const useProjectPersistenceStore = defineStore('project-persistence', () => {
    const status = ref<PersistenceStatus>('loading');
    const error = ref('');
    const label = computed(() => ({
        loading: '正在恢复', idle: '本地保存已就绪', saving: '正在保存', saved: '已自动保存', recovered: '已恢复本地工程', error: '自动保存不可用',
    })[status.value]);
    function setStatus(next: PersistenceStatus, message = ''): void { status.value = next; error.value = message; }
    return { status, error, label, setStatus };
});
