import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import type { TerrainConfig } from '@/domain/terrain';
import {
    territoryTerrainConfigKey,
    type TerritoryDerivedData,
} from '@/territory/derivedData';
import type { TerritoryDerivedDataGenerator } from '@/territory/derivedDataGenerator';
import {
    TERRITORY_GRID_CELL_COUNT,
    TERRITORY_GRID_HEIGHT,
    TERRITORY_GRID_WIDTH,
} from '@/territory/gridConfig';
import { useProjectStore } from './project';
import { useTerrainSettingsStore } from './terrainSettings';
import { useTerritoryDerivedStore } from './territoryDerived';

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

describe('territory derived store', () => {
    beforeEach(() => {
        setActivePinia(createPinia());
    });

    it('responds to confirmed terrain changes but ignores preview drafts', async () => {
        const requestedSeeds: string[] = [];
        const generator: TerritoryDerivedDataGenerator = {
            generate: async (config) => {
                requestedSeeds.push(config.seed);
                return fakeData(config);
            },
        };
        const projectStore = useProjectStore();
        const terrainSettings = useTerrainSettingsStore();
        const derivedStore = useTerritoryDerivedStore();
        const confirmedSeed = projectStore.project.terrain.seed;

        derivedStore.start(generator);
        await vi.waitFor(() => expect(derivedStore.status).toBe('ready'));
        expect(requestedSeeds).toEqual([confirmedSeed]);

        terrainSettings.beginPreview();
        terrainSettings.updateDraft({ ...terrainSettings.effectiveTerrain, seed: 'draft-only' });
        await Promise.resolve();
        expect(requestedSeeds).toEqual([confirmedSeed]);

        expect(terrainSettings.applyPreview()).toEqual({ status: 'applied' });
        await vi.waitFor(() => expect(requestedSeeds).toEqual([confirmedSeed, 'draft-only']));
        expect(derivedStore.status).toBe('ready');
        expect(derivedStore.data?.terrainKey).toBe(
            territoryTerrainConfigKey(projectStore.project.terrain),
        );
        derivedStore.dispose();
    });

    it('exposes a retryable error without keeping failed data', async () => {
        let attempts = 0;
        const generator: TerritoryDerivedDataGenerator = {
            generate: async (config) => {
                attempts++;
                if (attempts === 1) throw new Error('worker unavailable');
                return fakeData(config);
            },
        };
        const derivedStore = useTerritoryDerivedStore();
        derivedStore.start(generator);

        await vi.waitFor(() => expect(derivedStore.status).toBe('error'));
        expect(derivedStore.data).toBeNull();
        expect(derivedStore.errorMessage).toBe('worker unavailable');

        await derivedStore.retry();
        expect(derivedStore.status).toBe('ready');
        expect(derivedStore.errorMessage).toBeNull();
        expect(attempts).toBe(2);
        derivedStore.dispose();
    });
});
