import { describe, expect, it } from 'vitest';
import {
    annotationTextLayout,
    createGroundTextGeometry,
    floatingAnnotationVerticalLayout,
} from './annotationTextVisual';
import { MAP_HEIGHT, MAP_WIDTH } from './constants';

describe('annotation text visual', () => {
    it('scales floating and ground text dimensions without a fixed upper bound', () => {
        const small = annotationTextLayout(3, 0.1);
        expect(small.worldWidth).toBeCloseTo(0.12);
        expect(small.worldHeight).toBeCloseTo(0.04);
        const large = annotationTextLayout(3, 100);
        expect(large.worldWidth).toBeCloseTo(120);
        expect(large.worldHeight).toBeCloseTo(40);
    });

    it('drapes every ground-text vertex over the sampled terrain', () => {
        const anchor = { u: 0.5, v: 0.5 };
        const geometry = createGroundTextGeometry(
            anchor,
            annotationTextLayout(2, 1),
            (u, v) => u * 0.2 + v * 0.1,
        );
        const positions = geometry.getAttribute('position');

        for (let index = 0; index < positions.count; index++) {
            const u = anchor.u + positions.getX(index) / MAP_WIDTH;
            const v = anchor.v - positions.getZ(index) / MAP_HEIGHT;
            expect(positions.getY(index)).toBeCloseTo(u * 0.2 + v * 0.1 + 0.012, 5);
        }
        geometry.dispose();
    });

    it('keeps floating text above its ground leader at every size', () => {
        const small = floatingAnnotationVerticalLayout(0.4, annotationTextLayout(2, 0.1), 0.1);
        const large = floatingAnnotationVerticalLayout(0.4, annotationTextLayout(2, 2), 2);

        expect(small.labelCenterY).toBeCloseTo(0.4 + 0.055 + 0.012);
        expect(small.leaderEndY).toBeGreaterThan(small.leaderStartY);
        expect(large.leaderEndY - large.leaderStartY).toBeCloseTo(0.24);
    });
});
