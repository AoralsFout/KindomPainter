import { describe, expect, it } from 'vitest';
import { createDefaultTerrainConfig } from '@/domain/terrain';
import {
    createTerritoryDerivedData,
    territoryTerrainConfigKey,
} from './derivedData';

describe('territory derived data', () => {
    it('uses a stable key that covers nested generation parameters', () => {
        const config = createDefaultTerrainConfig('derived-key');
        const reordered = {
            mountains: { ...config.mountains },
            land: { ...config.land },
            mountainMaskRange: config.mountainMaskRange,
            seaLevel: config.seaLevel,
            mountainScale: config.mountainScale,
            noiseScale: config.noiseScale,
            sampleHeight: config.sampleHeight,
            sampleWidth: config.sampleWidth,
            seed: config.seed,
        };

        expect(territoryTerrainConfigKey(reordered)).toBe(territoryTerrainConfigKey(config));
        expect(territoryTerrainConfigKey({
            ...config,
            land: { ...config.land, persistence: config.land.persistence + 0.01 },
        })).not.toBe(territoryTerrainConfigKey(config));
    });

    it('combines one real land mask and its complete component labeling', () => {
        const config = createDefaultTerrainConfig('derived-real-gate');
        const data = createTerritoryDerivedData(config);
        const componentCellCount = data.landComponents.components.reduce(
            (total, component) => total + component.cellCount,
            0,
        );

        expect(data.terrainKey).toBe(territoryTerrainConfigKey(config));
        expect(data.landComponents.labels).toHaveLength(data.landMask.cellCount);
        expect(componentCellCount).toBe(data.landMask.landCellCount);
    });
});
