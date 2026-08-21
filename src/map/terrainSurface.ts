import type { NoiseFunction2D } from 'simplex-noise';
import * as THREE from 'three';
import { elevationToRgb } from '@/terrain/color';
import { DEFAULT_TERRAIN_OPTIONS, terrainHeightAt } from '@/terrain/generator';
import type { TerrainMeshResolution } from '@/terrain/quality';
import {
    INITIAL_TERRAIN_RESOLUTION,
    MAP_HEIGHT,
    MAP_WIDTH,
    TERRAIN_HEIGHT_SCALE,
} from './constants';

export function createTerrainGeometry(
    noise: NoiseFunction2D,
    resolution: TerrainMeshResolution = INITIAL_TERRAIN_RESOLUTION,
): THREE.PlaneGeometry {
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
        const u = x / MAP_WIDTH + 0.5;
        const v = z / MAP_HEIGHT + 0.5;
        const height = terrainHeightAt(u, v, noise);
        positions.setY(
            index,
            (height - DEFAULT_TERRAIN_OPTIONS.seaLevel) * TERRAIN_HEIGHT_SCALE,
        );

        const [red, green, blue] = elevationToRgb(
            height,
            DEFAULT_TERRAIN_OPTIONS.seaLevel,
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
