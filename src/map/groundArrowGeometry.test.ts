import { describe, expect, it } from 'vitest';
import { createGroundArrowGeometry } from './groundArrowGeometry';
import { worldPointToUv } from './mapCoordinates';

describe('createGroundArrowGeometry', () => {
    it('creates a flat broad shaft and a wider triangular head on the sampled surface', () => {
        const data = createGroundArrowGeometry(
            { u: 0.25, v: 0.5 },
            { u: 0.75, v: 0.5 },
            (u, v) => u + v,
        );

        expect(data).not.toBeNull();
        expect(data!.positions).toHaveLength(21);
        expect(data!.indices).toEqual([0, 1, 2, 2, 1, 3, 4, 5, 6]);
        const shaftWidth = Math.abs(data!.positions[2]! - data!.positions[5]!);
        const headWidth = Math.abs(data!.positions[14]! - data!.positions[17]!);
        expect(headWidth).toBeGreaterThan(shaftWidth);
        for (let index = 0; index < 7; index += 1) {
            const uv = worldPointToUv({ x: data!.positions[index * 3]!, z: data!.positions[index * 3 + 2]! });
            expect(data!.positions[index * 3 + 1]).toBeCloseTo(uv.u + uv.v + 0.006, 5);
        }
    });

    it('ignores a zero-length arrow', () => {
        expect(createGroundArrowGeometry({ u: 0.4, v: 0.4 }, { u: 0.4, v: 0.4 }, () => 0)).toBeNull();
    });
});
