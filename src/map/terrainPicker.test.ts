import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createDefaultTerrainConfig } from '@/domain/terrain';
import {
    MAP_HEIGHT,
    MAP_WIDTH,
    TERRAIN_HEIGHT_SCALE,
} from './constants';
import { createTerrainSampler } from '@/terrain/sampler';
import { createTerrainWorldHeightSampler } from './terrainSurface';
import {
    clientToNdc,
    clampUvToMap,
    isUvInsideMap,
    pickTerrainPoint,
    uvToWorldPoint,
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
        expect(worldPointToUv({ x: -MAP_WIDTH / 2, z: MAP_HEIGHT / 2 })).toEqual({ u: 0, v: 0 });
        expect(worldPointToUv({ x: MAP_WIDTH / 2, z: -MAP_HEIGHT / 2 })).toEqual({ u: 1, v: 1 });
        expect(worldPointToUv({ x: 0, z: 0 })).toEqual({ u: 0.5, v: 0.5 });
    });

    it('round-trips corners, center and interior points', () => {
        const points = [
            { u: 0, v: 0 },
            { u: 1, v: 1 },
            { u: 0, v: 1 },
            { u: 1, v: 0 },
            { u: 0.5, v: 0.5 },
            { u: 0.23, v: 0.79 },
        ];
        for (const uv of points) {
            const roundTrip = worldPointToUv(uvToWorldPoint(uv));
            expect(roundTrip.u).toBeCloseTo(uv.u, 12);
            expect(roundTrip.v).toBeCloseTo(uv.v, 12);
        }
    });

    it('accepts only logical coordinates inside the map', () => {
        expect(isUvInsideMap(0.5, 0.5)).toBe(true);
        expect(isUvInsideMap(0, 0)).toBe(true);
        expect(isUvInsideMap(1, 1)).toBe(true);
        expect(isUvInsideMap(-0.1, 0.5)).toBe(false);
        expect(isUvInsideMap(0.5, 1.1)).toBe(false);
        expect(isUvInsideMap(1.2, 0.5)).toBe(false);
    });

    it('clamps tolerated floating-point boundary errors to the public range', () => {
        expect(clampUvToMap(-5e-7, 1 + 5e-7)).toEqual({ u: 0, v: 1 });
        expect(clampUvToMap(-2e-6, 0.5)).toBeNull();
        expect(clampUvToMap(0.5, 1 + 2e-6)).toBeNull();
    });
});

describe('real terrain ray picking', () => {
    it('hits the displaced terrain surface, not the y=0 plane', () => {
        const config = createDefaultTerrainConfig('pick-test');
        const sample = createTerrainSampler(config);
        const sampleWorldHeight = createTerrainWorldHeightSampler(config);
        const camera = makeCamera();

        const { segmentsWidth: segW, segmentsHeight: segH } = TEST_RESOLUTION;
        let maxDisplacement = 0;

        // 遍历内部顶点，验证拾取结果与解析表面一致，且确实偏离了 y=0 平面。
        for (let i = 1; i < segW; i++) {
            for (let k = 1; k < segH; k++) {
                const u = i / segW;
                const v = k / segH;
                const worldX = (u - 0.5) * MAP_WIDTH;
                const worldZ = (0.5 - v) * MAP_HEIGHT;
                const surfaceY = (sample(u, v) - config.seaLevel) * TERRAIN_HEIGHT_SCALE;
                maxDisplacement = Math.max(maxDisplacement, Math.abs(surfaceY));

                const ndc = new THREE.Vector3(worldX, surfaceY, worldZ).project(camera);
                const pick = pickTerrainPoint(camera, sampleWorldHeight, ndc.x, ndc.y);

                expect(pick, `expected vertex (${i}, ${k}) to be pickable`).not.toBeNull();
                expect(pick!.worldX).toBeCloseTo(worldX, 4);
                expect(pick!.worldZ).toBeCloseTo(worldZ, 4);
                expect(pick!.worldY).toBeCloseTo(surfaceY, 4);
                expect(pick!.u).toBeCloseTo(u, 4);
                expect(pick!.v).toBeCloseTo(v, 4);
            }
        }

        // 默认地形在内部应存在明显高于海平面的地块，证明拾取的是位移后的表面。
        expect(maxDisplacement).toBeGreaterThan(0.02);
    });

    it('keeps the same logical point under a tilted perspective camera', () => {
        const config = createDefaultTerrainConfig('tilted-pick');
        const sampleWorldHeight = createTerrainWorldHeightSampler(config);
        const uv = { u: 0.62, v: 0.41 };
        const { x, z } = uvToWorldPoint(uv);
        const y = sampleWorldHeight(uv.u, uv.v);
        const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
        camera.position.set(0, 4, 4);
        camera.lookAt(0, 0, 0);
        camera.updateMatrixWorld();
        camera.updateProjectionMatrix();

        const ndc = new THREE.Vector3(x, y, z).project(camera);
        const pick = pickTerrainPoint(camera, sampleWorldHeight, ndc.x, ndc.y);

        expect(pick).not.toBeNull();
        expect(pick!.u).toBeCloseTo(uv.u, 5);
        expect(pick!.v).toBeCloseTo(uv.v, 5);
        expect(pick!.worldY).toBeCloseTo(y, 5);
    });

    it('returns null when the ray misses the terrain mesh', () => {
        const config = createDefaultTerrainConfig('pick-miss');
        const sampleWorldHeight = createTerrainWorldHeightSampler(config);
        const camera = makeCamera();

        // 相机正上方能看到地图外侧；外侧没有网格表面，命中应为空。
        const offMapPoints = [
            new THREE.Vector3(MAP_WIDTH / 2 + 1, 0, 0),
            new THREE.Vector3(-MAP_WIDTH / 2 - 1, 0, 0),
            new THREE.Vector3(0, 0, MAP_HEIGHT / 2 + 1),
        ];
        for (const point of offMapPoints) {
            const ndc = point.clone().project(camera);
            expect(pickTerrainPoint(camera, sampleWorldHeight, ndc.x, ndc.y)).toBeNull();
        }
    });
});
