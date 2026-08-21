import { describe, expect, it } from 'vitest';
import {
    DEFAULT_TERRAIN_MESH_QUALITY,
    TERRAIN_MESH_PRESETS,
    terrainMeshResolution,
    type TerrainMeshQuality,
} from './quality';
import {
    TERRITORY_GRID_CELL_COUNT,
    TERRITORY_GRID_HEIGHT,
    TERRITORY_GRID_RESOLUTION,
    TERRITORY_GRID_WIDTH,
} from '@/territory/gridConfig';

describe('terrain display quality presets', () => {
    it('maps draft, standard, and high to increasing 10:7 display meshes', () => {
        const qualities: TerrainMeshQuality[] = ['draft', 'standard', 'high'];
        const resolutions = qualities.map(terrainMeshResolution);

        expect(DEFAULT_TERRAIN_MESH_QUALITY).toBe('standard');
        expect(resolutions).toEqual([
            { segmentsWidth: 160, segmentsHeight: 112 },
            { segmentsWidth: 320, segmentsHeight: 224 },
            { segmentsWidth: 640, segmentsHeight: 448 },
        ]);
        resolutions.forEach(({ segmentsWidth, segmentsHeight }) => {
            expect(segmentsWidth / segmentsHeight).toBeCloseTo(10 / 7, 8);
        });
    });

    it('returns a copy so callers cannot mutate preset definitions', () => {
        const resolution = terrainMeshResolution('draft');
        resolution.segmentsWidth = 1;

        expect(TERRAIN_MESH_PRESETS.draft.segmentsWidth).toBe(160);
    });
});

describe('fixed territory resolution', () => {
    it('stays independent from every terrain display preset', () => {
        expect(TERRITORY_GRID_RESOLUTION).toEqual({ width: 1024, height: 716 });
        expect(TERRITORY_GRID_CELL_COUNT).toBe(733184);

        for (const preset of Object.values(TERRAIN_MESH_PRESETS)) {
            expect(preset.segmentsWidth).not.toBe(TERRITORY_GRID_WIDTH);
            expect(preset.segmentsHeight).not.toBe(TERRITORY_GRID_HEIGHT);
        }
    });
});
