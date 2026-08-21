import type { NoiseFunction2D } from 'simplex-noise';
import {
    fbm,
    ridgedMultifractal,
    type FbmOptions,
    type RidgedMultifractalOptions,
} from './noise';

export interface TerrainGenerationOptions {
    sampleWidth: number;
    sampleHeight: number;
    noiseScale: number;
    mountainScale: number;
    seaLevel: number;
    mountainMaskRange: number;
    land: FbmOptions;
    mountains: RidgedMultifractalOptions;
}

export const DEFAULT_TERRAIN_OPTIONS: TerrainGenerationOptions = {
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

// 矩形中心到边界的衰减：中心为 1，任意边缘为 0。
function rectangularCenterFalloff(
    x: number,
    y: number,
    width: number,
    height: number,
): number {
    const normalizedX = Math.abs(x - width / 2) / (width / 2);
    const normalizedY = Math.abs(y - height / 2) / (height / 2);
    return Math.max(0, 1 - Math.max(normalizedX, normalizedY));
}

// 在 UV 域中采样地形高度。此处只组合噪声，不依赖 Vue、Canvas 或 Three.js。
export function terrainHeightAt(
    u: number,
    v: number,
    noise: NoiseFunction2D,
    options: TerrainGenerationOptions = DEFAULT_TERRAIN_OPTIONS,
): number {
    const x = u * options.sampleWidth;
    const y = v * options.sampleHeight;
    const centerFalloff = rectangularCenterFalloff(
        x,
        y,
        options.sampleWidth,
        options.sampleHeight,
    );

    const land = (
        (fbm(
            x * options.noiseScale,
            y * options.noiseScale,
            noise,
            options.land,
        ) + 1) / 2
    ) * centerFalloff;

    const aspect = options.sampleWidth / options.sampleHeight;
    const mountainX = u * aspect * options.mountainScale;
    const mountainY = v * options.mountainScale;
    let mountains = ridgedMultifractal(
        mountainX,
        mountainY,
        noise,
        options.mountains,
    );

    if (land < options.seaLevel) {
        mountains = 0;
    } else if (land <= options.seaLevel + options.mountainMaskRange) {
        // 海岸过渡带内逐渐抬升；进入内陆后保留完整山脉高度。
        mountains *= (land - options.seaLevel) / options.mountainMaskRange;
    }

    return Math.min(land, options.seaLevel) + mountains;
}
