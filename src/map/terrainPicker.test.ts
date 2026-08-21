import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createDefaultTerrainConfig } from '@/domain/terrain';
import {
    MAP_HEIGHT,
    MAP_WIDTH,
    TERRAIN_HEIGHT_SCALE,
} from './constants';
import { createTerrainGeometry, createTerrainSampler } from './terrainSurface';
import {
    clientToNdc,
    isUvInsideMap,
    pickTerrainPoint,
    worldPointToUv,
} from './terrainPicker';

// 一个小而可控的显示网格，让测试命中点在顶点上，从而使断言精确。
const TEST_RESOLUTION = { segmentsWidth: 20, segmentsHeight: 14 };

function makeCamera(): THREE.PerspectiveCamera {
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
    // 正上方俯视，roll 固定，避免 lookAt 退化。
    camera.up.set(0, 0, -1);
    camera.position.set(0, 20, 0);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    return camera;
}

describe('terrain pointer coordinate helpers', () => {
    it('converts client pixels to NDC with a flipped y-axis', () => {
        const rect = { left: 100, top: 50, width: 200, height: 100 };
        expect(clientToNdc(100, 50, rect)).toEqual({ x: -1, y: 1 });
        expect(clientToNdc(300, 150, rect)).toEqual({ x: 1, y: -1 });
        expect(clientToNdc(200, 100, rect)).toEqual({ x: 0, y: 0 });
    });

    it('maps world corners and center to logical uv', () => {
        expect(worldPointToUv({ x: -MAP_WIDTH / 2, z: -MAP_HEIGHT / 2 })).toEqual({ u: 0, v: 0 });
        expect(worldPointToUv({ x: MAP_WIDTH / 2, z: MAP_HEIGHT / 2 })).toEqual({ u: 1, v: 1 });
        expect(worldPointToUv({ x: 0, z: 0 })).toEqual({ u: 0.5, v: 0.5 });
    });

    it('accepts only logical coordinates inside the map', () => {
        expect(isUvInsideMap(0.5, 0.5)).toBe(true);
        expect(isUvInsideMap(0, 0)).toBe(true);
        expect(isUvInsideMap(1, 1)).toBe(true);
        expect(isUvInsideMap(-0.1, 0.5)).toBe(false);
        expect(isUvInsideMap(0.5, 1.1)).toBe(false);
        expect(isUvInsideMap(1.2, 0.5)).toBe(false);
    });
});

describe('real terrain ray picking', () => {
    it('hits the displaced terrain surface, not the y=0 plane', () => {
        const config = createDefaultTerrainConfig('pick-test');
        const sample = createTerrainSampler(config);
        const geometry = createTerrainGeometry(config, TEST_RESOLUTION);
        const mesh = new THREE.Mesh(geometry);
        mesh.updateMatrixWorld();
        const camera = makeCamera();

        const { segmentsWidth: segW, segmentsHeight: segH } = TEST_RESOLUTION;
        let maxDisplacement = 0;

        // 遍历内部顶点，验证拾取结果与解析表面一致，且确实偏离了 y=0 平面。
        for (let i = 1; i < segW; i++) {
            for (let k = 1; k < segH; k++) {
                const u = i / segW;
                const v = k / segH;
                const worldX = (u - 0.5) * MAP_WIDTH;
                const worldZ = (v - 0.5) * MAP_HEIGHT;
                const surfaceY = (sample(u, v) - config.seaLevel) * TERRAIN_HEIGHT_SCALE;
                maxDisplacement = Math.max(maxDisplacement, Math.abs(surfaceY));

                const ndc = new THREE.Vector3(worldX, surfaceY, worldZ).project(camera);
                const pick = pickTerrainPoint(camera, mesh, ndc.x, ndc.y);

                expect(pick).not.toBeNull();
                expect(pick!.worldX).toBeCloseTo(worldX, 4);
                expect(pick!.worldZ).toBeCloseTo(worldZ, 4);
                expect(pick!.worldY).toBeCloseTo(surfaceY, 4);
                expect(pick!.u).toBeCloseTo(u, 4);
                expect(pick!.v).toBeCloseTo(v, 4);
            }
        }

        geometry.dispose();
        // 默认地形在内部应存在明显高于海平面的地块，证明拾取的是位移后的表面。
        expect(maxDisplacement).toBeGreaterThan(0.02);
    });

    it('returns null when the ray misses the terrain mesh', () => {
        const config = createDefaultTerrainConfig('pick-miss');
        const geometry = createTerrainGeometry(config, TEST_RESOLUTION);
        const mesh = new THREE.Mesh(geometry);
        mesh.updateMatrixWorld();
        const camera = makeCamera();

        // 相机正上方能看到地图外侧；外侧没有网格表面，命中应为空。
        const offMapPoints = [
            new THREE.Vector3(MAP_WIDTH / 2 + 1, 0, 0),
            new THREE.Vector3(-MAP_WIDTH / 2 - 1, 0, 0),
            new THREE.Vector3(0, 0, MAP_HEIGHT / 2 + 1),
        ];
        for (const point of offMapPoints) {
            const ndc = point.clone().project(camera);
            expect(pickTerrainPoint(camera, mesh, ndc.x, ndc.y)).toBeNull();
        }

        geometry.dispose();
    });
});
