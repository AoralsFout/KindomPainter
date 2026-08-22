import type { NoiseFunction2D } from 'simplex-noise';
import {
    terrainGenerationConfigOf,
    type TerrainConfig,
} from '@/domain/terrain';
import { terrainHeightAt } from './generator';
import { createSeededNoise } from './noise';

/** 纯确定性高度采样器，不依赖 Three.js、Vue 或显示网格。 */
export function createTerrainSampler(config: TerrainConfig): (u: number, v: number) => number {
    const noise: NoiseFunction2D = createSeededNoise(config.seed);
    const generationConfig = terrainGenerationConfigOf(config);
    return (u, v) => terrainHeightAt(u, v, noise, generationConfig);
}
