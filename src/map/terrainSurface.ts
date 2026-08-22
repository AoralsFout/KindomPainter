import type { NoiseFunction2D } from 'simplex-noise';
import * as THREE from 'three';
import {
    terrainGenerationConfigOf,
    type TerrainConfig,
} from '@/domain/terrain';
import { elevationToRgb } from '@/terrain/color';
import { terrainHeightAt } from '@/terrain/generator';
import { createSeededNoise } from '@/terrain/noise';
import type { TerrainMeshResolution } from '@/terrain/quality';
import {
    INITIAL_TERRAIN_RESOLUTION,
    MAP_HEIGHT,
    MAP_WIDTH,
    TERRAIN_HEIGHT_SCALE,
} from './constants';
import { worldPointToUv } from './mapCoordinates';

export function createTerrainGeometry(
    config: TerrainConfig,
    resolution: TerrainMeshResolution = INITIAL_TERRAIN_RESOLUTION,
): THREE.PlaneGeometry {
    const sampleHeight = createTerrainSampler(config);
    const geometry = new THREE.PlaneGeometry(
        MAP_WIDTH,
        MAP_HEIGHT,
        resolution.segmentsWidth,
        resolution.segmentsHeight,
    );
    geometry.rotateX(-Math.PI / 2);

    const positions = geometry.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(positions.count * 3);
    const color = new THREE.Color();

    for (let index = 0; index < positions.count; index++) {
        const x = positions.getX(index);
        const z = positions.getZ(index);
        const { u, v } = worldPointToUv({ x, z });
        const height = sampleHeight(u, v);
        positions.setY(
            index,
            (height - config.seaLevel) * TERRAIN_HEIGHT_SCALE,
        );

        const [red, green, blue] = elevationToRgb(
            height,
            config.seaLevel,
        );
        color.setRGB(red / 255, green / 255, blue / 255);
        colors[index * 3] = color.r;
        colors[index * 3 + 1] = color.g;
        colors[index * 3 + 2] = color.b;
    }

    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    return geometry;
}

export function createTerrainSampler(config: TerrainConfig): (u: number, v: number) => number {
    const noise: NoiseFunction2D = createSeededNoise(config.seed);
    const generationConfig = terrainGenerationConfigOf(config);
    return (u, v) => terrainHeightAt(u, v, noise, generationConfig);
}

export function createTerrainWorldHeightSampler(config: TerrainConfig): (u: number, v: number) => number {
    const sampleHeight = createTerrainSampler(config);
    return (u, v) => (sampleHeight(u, v) - config.seaLevel) * TERRAIN_HEIGHT_SCALE;
}
