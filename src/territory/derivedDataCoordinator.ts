import { cloneTerrainConfig, type TerrainConfig } from '@/domain/terrain';
import {
    territoryTerrainConfigKey,
    type TerritoryDerivedData,
} from './derivedData';
import type { TerritoryDerivedDataGenerator } from './derivedDataGenerator';

export type TerritoryDerivedRequestResult =
    | {
        readonly status: 'ready';
        readonly data: TerritoryDerivedData;
        readonly fromCache: boolean;
    }
    | { readonly status: 'stale' };

interface InFlightGeneration {
    readonly key: string;
    readonly promise: Promise<TerritoryDerivedData>;
}

/** 缓存派生结果，并保证只有最后一次请求能更新调用方状态。 */
export class TerritoryDerivedDataCoordinator {
    private readonly cache = new Map<string, TerritoryDerivedData>();
    private inFlight: InFlightGeneration | null = null;
    private latestRequestId = 0;
    private latestConfig: TerrainConfig | null = null;

    constructor(
        private readonly generator: TerritoryDerivedDataGenerator,
        private readonly cacheCapacity = 2,
    ) {
        if (!Number.isSafeInteger(cacheCapacity) || cacheCapacity <= 0) {
            throw new RangeError('领土派生缓存容量必须是正整数');
        }
    }

    async requestLatest(config: TerrainConfig): Promise<TerritoryDerivedRequestResult> {
        const snapshot = cloneTerrainConfig(config);
        const key = territoryTerrainConfigKey(snapshot);
        const requestId = ++this.latestRequestId;
        this.latestConfig = snapshot;

        const cached = this.takeCached(key);
        if (cached) {
            if (this.inFlight && this.inFlight.key !== key) {
                this.generator.cancel?.();
                this.inFlight = null;
            }
            return { status: 'ready', data: cached, fromCache: true };
        }

        let generation = this.inFlight;
        if (!generation || generation.key !== key) {
            const promise = this.generator.generate(snapshot);
            generation = { key, promise };
            this.inFlight = generation;
        }

        try {
            const data = await generation.promise;
            if (data.terrainKey !== key) {
                throw new Error('领土派生结果与请求的地形配置不匹配');
            }
            if (this.inFlight?.promise === generation.promise) this.inFlight = null;
            if (requestId !== this.latestRequestId) return { status: 'stale' };
            this.remember(data);
            return { status: 'ready', data, fromCache: false };
        } catch (error) {
            if (this.inFlight?.promise === generation.promise) this.inFlight = null;
            if (requestId !== this.latestRequestId) return { status: 'stale' };
            throw error;
        }
    }

    retryLatest(): Promise<TerritoryDerivedRequestResult> {
        if (!this.latestConfig) throw new Error('没有可重试的领土派生请求');
        return this.requestLatest(this.latestConfig);
    }

    dispose(): void {
        this.latestRequestId++;
        this.inFlight = null;
        this.generator.dispose?.();
        this.cache.clear();
    }

    private takeCached(key: string): TerritoryDerivedData | null {
        const data = this.cache.get(key);
        if (!data) return null;
        this.cache.delete(key);
        this.cache.set(key, data);
        return data;
    }

    private remember(data: TerritoryDerivedData): void {
        this.cache.delete(data.terrainKey);
        this.cache.set(data.terrainKey, data);
        while (this.cache.size > this.cacheCapacity) {
            const oldestKey = this.cache.keys().next().value as string | undefined;
            if (oldestKey === undefined) break;
            this.cache.delete(oldestKey);
        }
    }
}
