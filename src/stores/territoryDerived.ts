import { ref, shallowRef, watch, type WatchStopHandle } from 'vue';
import { defineStore } from 'pinia';
import { cloneTerrainConfig, type TerrainConfig } from '@/domain/terrain';
import {
    TerritoryDerivedDataCoordinator,
} from '@/territory/derivedDataCoordinator';
import type { TerritoryDerivedData } from '@/territory/derivedData';
import {
    WorkerTerritoryDerivedDataGenerator,
    type TerritoryDerivedDataGenerator,
} from '@/territory/derivedDataGenerator';
import { useProjectStore } from './project';

export type TerritoryDerivedStatus = 'idle' | 'loading' | 'ready' | 'error';

export const useTerritoryDerivedStore = defineStore('territory-derived', () => {
    const projectStore = useProjectStore();
    const status = ref<TerritoryDerivedStatus>('idle');
    const data = shallowRef<TerritoryDerivedData | null>(null);
    const errorMessage = ref<string | null>(null);
    let coordinator: TerritoryDerivedDataCoordinator | null = null;
    let stopConfirmedTerrainWatch: WatchStopHandle | null = null;
    let desiredTerrain: TerrainConfig | null = null;

    async function loadConfirmedTerrain(terrain: TerrainConfig): Promise<void> {
        const activeCoordinator = coordinator;
        if (!activeCoordinator) throw new Error('领土派生服务尚未启动');
        desiredTerrain = cloneTerrainConfig(terrain);
        status.value = 'loading';
        errorMessage.value = null;
        try {
            const result = await activeCoordinator.requestLatest(desiredTerrain);
            if (result.status === 'stale' || coordinator !== activeCoordinator) return;
            data.value = result.data;
            status.value = 'ready';
        } catch (error) {
            if (coordinator !== activeCoordinator) return;
            data.value = null;
            status.value = 'error';
            errorMessage.value = error instanceof Error ? error.message : String(error);
        }
    }

    function start(generator?: TerritoryDerivedDataGenerator): void {
        if (coordinator) return;
        coordinator = new TerritoryDerivedDataCoordinator(
            generator ?? new WorkerTerritoryDerivedDataGenerator(),
        );
        // 只监听项目内已确认配置；terrainSettings.draft 的预览变化不会触发派生。
        stopConfirmedTerrainWatch = watch(
            () => projectStore.project.terrain,
            (terrain) => void loadConfirmedTerrain(terrain),
            { deep: true, immediate: true },
        );
    }

    async function retry(): Promise<void> {
        if (!coordinator || !desiredTerrain) throw new Error('没有可重试的领土派生请求');
        await loadConfirmedTerrain(desiredTerrain);
    }

    function dispose(): void {
        stopConfirmedTerrainWatch?.();
        stopConfirmedTerrainWatch = null;
        coordinator?.dispose();
        coordinator = null;
        desiredTerrain = null;
        data.value = null;
        status.value = 'idle';
        errorMessage.value = null;
    }

    return {
        status,
        data,
        errorMessage,
        start,
        retry,
        dispose,
    };
});
