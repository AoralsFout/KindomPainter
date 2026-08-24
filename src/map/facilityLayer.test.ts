import { describe, expect, it } from 'vitest';
import { facilityVisualLayout } from './facilityLayer';

describe('facilityVisualLayout', () => {
    it('scales the icon, floating name and their spacing with one multiplier', () => {
        const normal = facilityVisualLayout(6, 1);
        const compact = facilityVisualLayout(6, 0.35);

        expect(compact.iconScale).toBeCloseTo(normal.iconScale * 0.35);
        expect(compact.labelWidth).toBeCloseTo(normal.labelWidth * 0.35);
        expect(compact.labelHeight).toBeCloseTo(normal.labelHeight * 0.35);
        expect(compact.labelOffsetY).toBeCloseTo(normal.labelOffsetY * 0.35);
    });

    it('keeps long-name width bounded before applying the facility multiplier', () => {
        expect(facilityVisualLayout(100, 2).labelWidth).toBeCloseTo(4.8);
    });
});
