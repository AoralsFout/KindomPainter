import { describe, expect, it } from 'vitest';
import { terrainHeightAt } from './generator';
import { createSeededNoise } from './noise';

const SAMPLE_POINTS = [
    [0.15, 0.2],
    [0.32, 0.71],
    [0.5, 0.5],
    [0.83, 0.43],
] as const;

function sampleTerrain(seed: string): number[] {
    const noise = createSeededNoise(seed);
    return SAMPLE_POINTS.map(([u, v]) => terrainHeightAt(u, v, noise));
}

describe('terrainHeightAt', () => {
    it('reproduces the same terrain for the same seed', () => {
        expect(sampleTerrain('kingdom-painter')).toEqual(sampleTerrain('kingdom-painter'));
    });

    it('changes the terrain when the seed changes', () => {
        expect(sampleTerrain('first-world')).not.toEqual(sampleTerrain('second-world'));
    });

    it.each([
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
    ])('keeps the map corner (%s, %s) at the falloff floor', (u, v) => {
        const noise = createSeededNoise('edge-test');
        expect(terrainHeightAt(u, v, noise)).toBe(0);
    });
});
