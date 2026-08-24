import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createHorizontalFacilityIcon } from './facilityLayer';
import { facilityVisualLayout } from './facilityVisual';

describe('facilityVisualLayout', () => {
    it('scales the icon, floating name and their spacing with one multiplier', () => {
        const normal = facilityVisualLayout(6, 1);
        const compact = facilityVisualLayout(6, 0.35);

        expect(compact.iconScale).toBeCloseTo(normal.iconScale * 0.35);
        expect(compact.iconOffsetY).toBeCloseTo(normal.iconOffsetY * 0.35);
        expect(compact.labelWidth).toBeCloseTo(normal.labelWidth * 0.35);
        expect(compact.labelHeight).toBeCloseTo(normal.labelHeight * 0.35);
        expect(compact.labelOffsetY).toBeCloseTo(normal.labelOffsetY * 0.35);
    });

    it('keeps long-name width bounded before applying the facility multiplier', () => {
        expect(facilityVisualLayout(100, 2).labelWidth).toBeCloseTo(4.8);
    });

    it('places the horizontal icon above the ground and the name above the icon', () => {
        const layout = facilityVisualLayout(6, 0.1);

        expect(layout.iconOffsetY).toBeGreaterThan(0);
        expect(layout.iconOffsetY).toBeLessThan(layout.iconScale / 2);
        expect(layout.labelOffsetY - layout.labelHeight / 2).toBeGreaterThan(layout.iconOffsetY);
    });

    it('builds the icon as a horizontal ground plane', () => {
        const icon = createHorizontalFacilityIcon(new THREE.Texture(), 0.1);
        const normals = icon.geometry.getAttribute('normal');
        expect(icon).toBeInstanceOf(THREE.Mesh);
        expect(Math.abs(normals.getY(0))).toBeCloseTo(1);
        expect(Math.abs(normals.getZ(0))).toBeCloseTo(0);
        icon.geometry.dispose();
        (icon.material as THREE.Material).dispose();
    });
});
