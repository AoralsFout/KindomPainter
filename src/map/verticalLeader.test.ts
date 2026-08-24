import { describe, expect, it } from 'vitest';
import { createVerticalLeaderLine } from './verticalLeader';

describe('createVerticalLeaderLine', () => {
    it('connects two heights without changing the horizontal anchor', () => {
        const line = createVerticalLeaderLine(0.012, 0.42, '#ef5b47');
        line.geometry.computeBoundingBox();
        const bounds = line.geometry.boundingBox!;

        expect(line.position.x).toBe(0);
        expect(line.position.y).toBe(0);
        expect(line.position.z).toBe(0);
        expect(bounds.min.y).toBeCloseTo(0.012);
        expect(bounds.max.y).toBeCloseTo(0.42);
        expect(bounds.max.y - bounds.min.y).toBeCloseTo(0.42 - 0.012);
        expect(bounds.max.x).toBeCloseTo(0.008);
        expect(line.material.opacity).toBeLessThan(1);
        expect(line.userData).toEqual({});

        line.geometry.dispose();
        line.material.dispose();
    });

    it('stays thin for the default small-scale labels', () => {
        const line = createVerticalLeaderLine(0, 0.035, '#ffe7a3');
        line.geometry.computeBoundingBox();

        expect(line.geometry.boundingBox!.max.x).toBeCloseTo(0.0015);

        line.geometry.dispose();
        line.material.dispose();
    });

    it('uses a brighter opaque-looking treatment while selected', () => {
        const line = createVerticalLeaderLine(0, 1, '#123456', true);

        expect(line.material.color.getHex()).toBe(0xffffff);
        expect(line.material.opacity).toBe(0.95);

        line.geometry.dispose();
        line.material.dispose();
    });
});
