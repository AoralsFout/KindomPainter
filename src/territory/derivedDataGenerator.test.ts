import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDefaultTerrainConfig, type TerrainConfig } from '@/domain/terrain';
import {
    territoryTerrainConfigKey,
    type TerritoryDerivedData,
} from './derivedData';
import { WorkerTerritoryDerivedDataGenerator } from './derivedDataGenerator';
import type {
    TerritoryDerivedWorkerRequest,
    TerritoryDerivedWorkerResponse,
} from './derivedDataWorkerProtocol';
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

class FakeWorker {
    static instances: FakeWorker[] = [];

    onmessage: ((event: MessageEvent<TerritoryDerivedWorkerResponse>) => void) | null = null;
    onerror: ((event: ErrorEvent) => void) | null = null;
    terminated = false;
    request: TerritoryDerivedWorkerRequest | null = null;

    constructor() {
        FakeWorker.instances.push(this);
    }

    postMessage(request: TerritoryDerivedWorkerRequest): void {
        this.request = request;
    }

    terminate(): void {
        this.terminated = true;
    }

    succeed(data: TerritoryDerivedData): void {
        this.onmessage?.({
            data: {
                type: 'territory-derived-data-ready',
                requestId: this.request!.requestId,
                data,
            },
        } as MessageEvent<TerritoryDerivedWorkerResponse>);
    }
}

describe('worker territory derived data generator', () => {
    beforeEach(() => {
        FakeWorker.instances = [];
        vi.stubGlobal('Worker', FakeWorker);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('terminates obsolete work and resolves only the newest worker result', async () => {
        const generator = new WorkerTerritoryDerivedDataGenerator();
        const firstConfig = createDefaultTerrainConfig('worker-first');
        const latestConfig = createDefaultTerrainConfig('worker-latest');
        const firstPromise = generator.generate(firstConfig);
        const firstRejection = expect(firstPromise).rejects.toMatchObject({ name: 'AbortError' });
        const latestPromise = generator.generate(latestConfig);

        expect(FakeWorker.instances).toHaveLength(2);
        expect(FakeWorker.instances[0]!.terminated).toBe(true);
        expect(FakeWorker.instances[1]!.request?.terrain).toEqual(latestConfig);
        expect(FakeWorker.instances[1]!.request?.terrain).not.toBe(latestConfig);
        FakeWorker.instances[1]!.succeed(fakeData(latestConfig));

        await firstRejection;
        await expect(latestPromise).resolves.toMatchObject({
            terrainKey: territoryTerrainConfigKey(latestConfig),
        });
        expect(FakeWorker.instances[1]!.terminated).toBe(true);
    });
});
