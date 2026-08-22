import { describe, expect, it, vi } from 'vitest';
import { MAP_HEIGHT, MAP_WIDTH } from './constants';
import { TerritoryStrokeLayer } from './territoryStrokeLayer';

describe('territory stroke display layer', () => {
    it('projects land points above terrain and water points above sea level', () => {
        const layer = new TerritoryStrokeLayer((u, v) => u + v - 0.5);
        layer.show([{ u: 0, v: 0 }, { u: 1, v: 1 }], '#D55E00');
        const positions = layer.line.geometry.attributes.position!;

        expect(layer.line.visible).toBe(true);
        expect(positions.getX(0)).toBeCloseTo(-MAP_WIDTH / 2);
        expect(positions.getZ(0)).toBeCloseTo(MAP_HEIGHT / 2);
        expect(positions.getY(0)).toBeCloseTo(0.012);
        expect(positions.getX(1)).toBeCloseTo(MAP_WIDTH / 2);
        expect(positions.getZ(1)).toBeCloseTo(-MAP_HEIGHT / 2);
        expect(positions.getY(1)).toBeCloseTo(1.512);
        expect(layer.material.color.getHexString()).toBe('d55e00');
        layer.dispose();
    });

    it('reprojects on terrain changes and releases replaced geometry', () => {
        const layer = new TerritoryStrokeLayer(() => 1);
        layer.show([{ u: 0.2, v: 0.2 }, { u: 0.3, v: 0.3 }], '#0072B2');
        const firstGeometry = layer.line.geometry;
        const dispose = vi.spyOn(firstGeometry, 'dispose');

        layer.reproject(() => 2);

        expect(dispose).toHaveBeenCalledOnce();
        expect(layer.line.geometry.attributes.position!.getY(0)).toBeCloseTo(2.012);
        layer.clear();
        expect(layer.line.visible).toBe(false);
        layer.dispose();
    });

    it('keeps an invalid retry stroke visible on the water surface', () => {
        const layer = new TerritoryStrokeLayer(() => -2);
        layer.show([{ u: 0.2, v: 0.2 }, { u: 0.3, v: 0.3 }], '#C2413B');

        expect(layer.line.geometry.attributes.position!.getY(0)).toBeCloseTo(0.012);
        expect(layer.material.color.getHexString()).toBe('c2413b');
        expect(layer.line.visible).toBe(true);
        layer.dispose();
    });
});
