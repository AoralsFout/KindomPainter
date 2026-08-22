import { cloneTerrainConfig, type TerrainConfig } from '@/domain/terrain';
import type { TerrainMeshResolution } from '@/terrain/quality';

export const TERRAIN_REBUILD_DEBOUNCE_MS = 100;

export type TerrainRebuild = (
    terrain: TerrainConfig,
    resolution: TerrainMeshResolution,
) => void;

// 合并连续的滑块输入，只执行最后一次地形重建；dispose 后不再执行遗留任务。
export class TerrainRebuildScheduler {
    private timeout: ReturnType<typeof setTimeout> | null = null;
    private disposed = false;

    constructor(
        private readonly rebuild: TerrainRebuild,
        private readonly delay = TERRAIN_REBUILD_DEBOUNCE_MS,
    ) {}

    schedule(terrain: TerrainConfig, resolution: TerrainMeshResolution): void {
        if (this.disposed) return;
        if (this.timeout !== null) clearTimeout(this.timeout);
        const terrainSnapshot = cloneTerrainConfig(terrain);
        const resolutionSnapshot = { ...resolution };
        this.timeout = setTimeout(() => {
            this.timeout = null;
            if (!this.disposed) this.rebuild(terrainSnapshot, resolutionSnapshot);
        }, this.delay);
    }

    dispose(): void {
        this.disposed = true;
        if (this.timeout !== null) clearTimeout(this.timeout);
        this.timeout = null;
    }
}
