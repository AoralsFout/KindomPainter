export interface LandNoiseConfig {
    octaves: number;
    lacunarity: number;
    persistence: number;
    rotationStep: number;
}

export interface MountainNoiseConfig {
    octaves: number;
    lacunarity: number;
    gain: number;
    ridgeOffset: number;
}

export interface TerrainConfig {
    seed: string;
    sampleWidth: number;
    sampleHeight: number;
    noiseScale: number;
    mountainScale: number;
    seaLevel: number;
    mountainMaskRange: number;
    land: LandNoiseConfig;
    mountains: MountainNoiseConfig;
}

export const DEFAULT_TERRAIN_SEED = '1145141919810';

export function createDefaultTerrainConfig(
    seed: string = DEFAULT_TERRAIN_SEED,
): TerrainConfig {
    return {
        seed,
        sampleWidth: 1000,
        sampleHeight: 700,
        noiseScale: 0.005,
        mountainScale: 4,
        seaLevel: 0.3,
        mountainMaskRange: 0.2,
        land: {
            octaves: 6,
            lacunarity: 2,
            persistence: 0.5,
            rotationStep: Math.PI / 4,
        },
        mountains: {
            octaves: 6,
            lacunarity: 2,
            gain: 0.5,
            ridgeOffset: 0.9,
        },
    };
}

export function cloneTerrainConfig(config: TerrainConfig): TerrainConfig {
    return {
        ...config,
        land: { ...config.land },
        mountains: { ...config.mountains },
    };
}

export type TerrainGenerationConfig = Omit<TerrainConfig, 'seed'>;

export function terrainGenerationConfigOf(config: TerrainConfig): TerrainGenerationConfig {
    const { seed: _seed, ...generationConfig } = config;
    return generationConfig;
}
