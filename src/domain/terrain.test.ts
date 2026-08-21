import { describe, expect, it } from 'vitest';
import { validateWorldProject } from './codec';
import { createEmptyWorldProject } from './project';
import {
    createDefaultTerrainConfig,
    DEFAULT_TERRAIN_SEED,
    terrainGenerationConfigOf,
} from './terrain';
import { DEFAULT_TERRAIN_OPTIONS } from '@/terrain/generator';

describe('terrain project configuration', () => {
    it('creates an independent serializable default configuration', () => {
        const first = createDefaultTerrainConfig();
        const second = createDefaultTerrainConfig();

        first.land.octaves = 2;

        expect(second.seed).toBe(DEFAULT_TERRAIN_SEED);
        expect(second.land.octaves).toBe(6);
        expect(JSON.parse(JSON.stringify(second))).toEqual(second);
    });

    it('uses the same generation defaults as the terrain sampler', () => {
        expect(terrainGenerationConfigOf(createDefaultTerrainConfig())).toEqual(
            DEFAULT_TERRAIN_OPTIONS,
        );
    });

    it('stores a requested seed in every new project', () => {
        expect(createEmptyWorldProject({ terrainSeed: 'my-world' }).terrain.seed).toBe('my-world');
    });

    it('reports invalid world terrain parameters by field path', () => {
        const project = createEmptyWorldProject({
            id: 'project:terrain-test',
            rootBranchId: 'branch:root',
        });
        project.terrain.seaLevel = 1.2;

        const result = validateWorldProject(project);

        expect(result.valid).toBe(false);
        if (result.valid) return;
        expect(result.issues).toContainEqual({
            path: '$.terrain.seaLevel',
            message: '必须是有限数字，范围 0 到 1',
        });
    });
});
