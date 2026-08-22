import { describe, expect, it } from 'vitest';
import { createDefaultTerrainConfig } from '@/domain/terrain';
import { terrainMeshResolution } from '@/terrain/quality';
import { createTerrainSampler } from '@/terrain/sampler';
import { createTerrainGeometry } from './terrainSurface';

const POINTS = [
    [0.2, 0.3],
    [0.5, 0.5],
    [0.75, 0.61],
] as const;

describe('terrain surface from confirmed project config', () => {
    it('reproduces identical heights from the same complete configuration', () => {
        const config = createDefaultTerrainConfig('confirmed-world');
        const first = createTerrainSampler(config);
        const second = createTerrainSampler(config);

        expect(POINTS.map(([u, v]) => first(u, v))).toEqual(
            POINTS.map(([u, v]) => second(u, v)),
        );
    });

    it('keeps the height function independent from mesh quality', () => {
        const config = createDefaultTerrainConfig('quality-test');
        const sample = createTerrainSampler(config);
        const expectedHeights = POINTS.map(([u, v]) => sample(u, v));

        // 用轻量网格子集验证：显示精度不会影响高度函数本身。
        const qualities = ['verylow', 'low', 'medium'] as const;
        for (const quality of qualities) {
            const geometry = createTerrainGeometry(config, terrainMeshResolution(quality));
            expect(POINTS.map(([u, v]) => sample(u, v))).toEqual(expectedHeights);
            expect(geometry.parameters.widthSegments).toBe(
                terrainMeshResolution(quality).segmentsWidth,
            );
            geometry.dispose();
        }
    });

    it('responds to confirmed generation parameters, not only the seed', () => {
        const base = createDefaultTerrainConfig('parameter-test');
        const changed = {
            ...base,
            land: { ...base.land, persistence: 0.1 },
        };

        expect(POINTS.map(([u, v]) => createTerrainSampler(base)(u, v))).not.toEqual(
            POINTS.map(([u, v]) => createTerrainSampler(changed)(u, v)),
        );
    });
});
