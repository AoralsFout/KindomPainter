import { describe, expect, it } from 'vitest';
import { createDefaultTerrainConfig } from '@/domain/terrain';
import { TERRAIN_MESH_PRESETS } from '@/terrain/quality';
import {
    TERRITORY_GRID_CELL_COUNT,
    TERRITORY_GRID_HEIGHT,
    TERRITORY_GRID_WIDTH,
} from './gridConfig';
import {
    createTerritoryLandMask,
    createTerritoryLandMaskFromSampler,
    isLandCell,
} from './landMask';

describe('fixed territory land mask', () => {
    it('uses one compact bit per cell and stays separate from every display preset', () => {
        const mask = createTerritoryLandMaskFromSampler(() => 0, 1);

        expect(mask).toMatchObject({
            width: 1024,
            height: 716,
            cellCount: 733184,
            landCellCount: 0,
        });
        expect(mask.bits).toHaveLength(Math.ceil(TERRITORY_GRID_CELL_COUNT / 8));
        for (const preset of Object.values(TERRAIN_MESH_PRESETS)) {
            expect(mask.width).not.toBe(preset.segmentsWidth);
            expect(mask.height).not.toBe(preset.segmentsHeight);
        }
    });

    it('stores rows from the logical bottom and bits from low to high', () => {
        const mask = createTerritoryLandMaskFromSampler(
            (u, v) => (u < 0.5 && v < 0.5 ? 1 : 0),
            0.5,
        );
        const middleColumn = TERRITORY_GRID_WIDTH / 2;
        const middleRow = TERRITORY_GRID_HEIGHT / 2;

        expect(mask.landCellCount).toBe(middleColumn * middleRow);
        expect(isLandCell(mask, 0)).toBe(true);
        expect(isLandCell(mask, middleColumn - 1)).toBe(true);
        expect(isLandCell(mask, middleColumn)).toBe(false);
        expect(isLandCell(mask, middleRow * TERRITORY_GRID_WIDTH)).toBe(false);
        expect(mask.bits[0]).toBe(0xff);
    });

    it('treats the exact sea-level threshold as land', () => {
        const mask = createTerritoryLandMaskFromSampler(() => 0.3, 0.3);

        expect(mask.landCellCount).toBe(TERRITORY_GRID_CELL_COUNT);
        expect(isLandCell(mask, TERRITORY_GRID_CELL_COUNT - 1)).toBe(true);
    });

    it('reproduces the same real water and land cells from the same TerrainConfig', () => {
        const config = createDefaultTerrainConfig('territory-mask-gate');
        const first = createTerritoryLandMask(config);
        const second = createTerritoryLandMask(config);
        const changed = createTerritoryLandMask(createDefaultTerrainConfig('territory-mask-changed'));

        expect(second.landCellCount).toBe(first.landCellCount);
        expect(second.bits).toEqual(first.bits);
        expect(changed.bits).not.toEqual(first.bits);
        expect(first.landCellCount).toBeGreaterThan(0);
        expect(first.landCellCount).toBeLessThan(TERRITORY_GRID_CELL_COUNT);
        expect(isLandCell(first, 0)).toBe(false);
        expect(isLandCell(first, TERRITORY_GRID_CELL_COUNT - 1)).toBe(false);
    });

    it('rejects invalid linear cell indices', () => {
        const mask = createTerritoryLandMaskFromSampler(() => 0, 1);

        expect(() => isLandCell(mask, -1)).toThrow(RangeError);
        expect(() => isLandCell(mask, TERRITORY_GRID_CELL_COUNT)).toThrow(RangeError);
        expect(() => isLandCell(mask, 0.5)).toThrow(RangeError);
    });
});
