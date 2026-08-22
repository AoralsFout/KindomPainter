import { describe, expect, it } from 'vitest';
import { createDefaultTerrainConfig, type TerrainConfig } from '@/domain/terrain';
import {
    territoryTerrainConfigKey,
    type TerritoryDerivedData,
} from './derivedData';
import { TerritoryDerivedDataCoordinator } from './derivedDataCoordinator';
import type { TerritoryDerivedDataGenerator } from './derivedDataGenerator';
import {
    TERRITORY_GRID_CELL_COUNT,
    TERRITORY_GRID_HEIGHT,
    TERRITORY_GRID_WIDTH,
} from './gridConfig';

function fakeData(config: TerrainConfig): TerritoryDerivedData {
    return {
        terrainKey: territoryTerrainConfigKey(config),
        landMask: {
            width: TERRITORY_GRID_WIDTH,
            height: TERRITORY_GRID_HEIGHT,
            cellCount: TERRITORY_GRID_CELL_COUNT,
            bits: new Uint8Array(0),
            landCellCount: 0,
        },
        landComponents: {
            width: TERRITORY_GRID_WIDTH,
            height: TERRITORY_GRID_HEIGHT,
            cellCount: TERRITORY_GRID_CELL_COUNT,
            labels: new Uint32Array(0),
            components: [],
        },
    };
}

function deferred<T>(): {
    promise: Promise<T>;
    resolve(value: T): void;
    reject(reason: Error): void;
} {
    let resolvePromise!: (value: T) => void;
    let rejectPromise!: (reason: Error) => void;
    return {
        promise: new Promise<T>((resolve, reject) => {
            resolvePromise = resolve;
            rejectPromise = reject;
        }),
        resolve: resolvePromise,
        reject: rejectPromise,
    };
}

describe('territory derived data coordinator', () => {
    it('reuses the same in-flight request and then the cached result', async () => {
        const config = createDefaultTerrainConfig('cache');
        let calls = 0;
        const pending = deferred<TerritoryDerivedData>();
        const generator: TerritoryDerivedDataGenerator = {
            generate: async () => {
                calls++;
                return pending.promise;
            },
        };
        const coordinator = new TerritoryDerivedDataCoordinator(generator);

        const first = coordinator.requestLatest(config);
        const second = coordinator.requestLatest(config);
        expect(calls).toBe(1);
        pending.resolve(fakeData(config));

        expect(await first).toEqual({ status: 'stale' });
        expect(await second).toMatchObject({ status: 'ready', fromCache: false });
        expect(await coordinator.requestLatest(config)).toMatchObject({
            status: 'ready',
            fromCache: true,
        });
        expect(calls).toBe(1);
    });

    it('only publishes the newest configuration when requests finish out of order', async () => {
        const firstConfig = createDefaultTerrainConfig('first');
        const latestConfig = createDefaultTerrainConfig('latest');
        const pending = new Map<string, ReturnType<typeof deferred<TerritoryDerivedData>>>();
        const generator: TerritoryDerivedDataGenerator = {
            generate: async (config) => {
                const request = deferred<TerritoryDerivedData>();
                pending.set(config.seed, request);
                return request.promise;
            },
        };
        const coordinator = new TerritoryDerivedDataCoordinator(generator);

        const first = coordinator.requestLatest(firstConfig);
        const latest = coordinator.requestLatest(latestConfig);
        pending.get('latest')!.resolve(fakeData(latestConfig));
        expect(await latest).toMatchObject({
            status: 'ready',
            data: { terrainKey: territoryTerrainConfigKey(latestConfig) },
        });
        pending.get('first')!.resolve(fakeData(firstConfig));
        expect(await first).toEqual({ status: 'stale' });
    });

    it('cancels obsolete generation when switching back to a cached configuration', async () => {
        const cachedConfig = createDefaultTerrainConfig('cached-again');
        const obsoleteConfig = createDefaultTerrainConfig('obsolete');
        const obsolete = deferred<TerritoryDerivedData>();
        let cancellations = 0;
        const generator: TerritoryDerivedDataGenerator = {
            generate: async (config) => (
                config.seed === cachedConfig.seed ? fakeData(config) : obsolete.promise
            ),
            cancel: () => {
                cancellations++;
                obsolete.reject(new Error('cancelled'));
            },
        };
        const coordinator = new TerritoryDerivedDataCoordinator(generator);
        await coordinator.requestLatest(cachedConfig);

        const obsoleteRequest = coordinator.requestLatest(obsoleteConfig);
        await expect(coordinator.requestLatest(cachedConfig)).resolves.toMatchObject({
            status: 'ready',
            fromCache: true,
        });
        await expect(obsoleteRequest).resolves.toEqual({ status: 'stale' });
        expect(cancellations).toBe(1);
    });

    it('does not cache a failure and can retry the latest configuration', async () => {
        const config = createDefaultTerrainConfig('retry');
        let calls = 0;
        const generator: TerritoryDerivedDataGenerator = {
            generate: async () => {
                calls++;
                if (calls === 1) throw new Error('temporary failure');
                return fakeData(config);
            },
        };
        const coordinator = new TerritoryDerivedDataCoordinator(generator);

        await expect(coordinator.requestLatest(config)).rejects.toThrow('temporary failure');
        await expect(coordinator.retryLatest()).resolves.toMatchObject({
            status: 'ready',
            fromCache: false,
        });
        expect(calls).toBe(2);
    });

    it('rejects mismatched worker results instead of poisoning the cache', async () => {
        const config = createDefaultTerrainConfig('requested');
        const mismatched = createDefaultTerrainConfig('wrong-result');
        let calls = 0;
        const coordinator = new TerritoryDerivedDataCoordinator({
            generate: async () => {
                calls++;
                return calls === 1 ? fakeData(mismatched) : fakeData(config);
            },
        });

        await expect(coordinator.requestLatest(config)).rejects.toThrow('不匹配');
        await expect(coordinator.retryLatest()).resolves.toMatchObject({ status: 'ready' });
        expect(calls).toBe(2);
    });
});
