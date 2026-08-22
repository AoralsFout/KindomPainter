import { cloneTerrainConfig, type TerrainConfig } from '@/domain/terrain';
import {
    labelLandComponents,
    type TerritoryConnectedComponentMap,
} from './connectedComponents';
import { createTerritoryLandMask, type TerritoryLandMask } from './landMask';

const TERRITORY_DERIVATION_VERSION = 1;

export interface TerritoryDerivedData {
    readonly terrainKey: string;
    readonly landMask: TerritoryLandMask;
    readonly landComponents: TerritoryConnectedComponentMap;
}

/** 为所有影响地形采样的字段生成与对象属性顺序无关的稳定键。 */
export function territoryTerrainConfigKey(config: TerrainConfig): string {
    return JSON.stringify([
        TERRITORY_DERIVATION_VERSION,
        config.seed,
        config.sampleWidth,
        config.sampleHeight,
        config.noiseScale,
        config.mountainScale,
        config.seaLevel,
        config.mountainMaskRange,
        config.land.octaves,
        config.land.lacunarity,
        config.land.persistence,
        config.land.rotationStep,
        config.mountains.octaves,
        config.mountains.lacunarity,
        config.mountains.gain,
        config.mountains.ridgeOffset,
    ]);
}

/** 同步纯函数入口；生产环境由 Worker 调用，测试与降级路径也可直接复用。 */
export function createTerritoryDerivedData(config: TerrainConfig): TerritoryDerivedData {
    const snapshot = cloneTerrainConfig(config);
    const landMask = createTerritoryLandMask(snapshot);
    return Object.freeze({
        terrainKey: territoryTerrainConfigKey(snapshot),
        landMask,
        landComponents: labelLandComponents(landMask),
    });
}
