import { describe, expect, it, vi } from 'vitest';
import { PROJECT_VERSION } from './model';
import { createEmptyWorldProject } from './project';
import { makeEmptyProjectFixture } from './testing/projectFixtures';
import { createDefaultTerrainConfig } from './terrain';

describe('createEmptyWorldProject', () => {
    it('creates a real empty world with one empty root branch', () => {
        const createId = vi.fn()
            .mockReturnValueOnce('project:generated')
            .mockReturnValueOnce('branch:generated');

        const project = createEmptyWorldProject({}, createId);

        expect(project).toEqual({
            version: PROJECT_VERSION,
            id: 'project:generated',
            name: '未命名世界',
            terrain: createDefaultTerrainConfig(),
            countries: [],
            branches: [
                { id: 'branch:generated', name: '主世界线', events: [] },
            ],
            rootBranchId: 'branch:generated',
        });
        expect(createId).toHaveBeenNthCalledWith(1, 'project');
        expect(createId).toHaveBeenNthCalledWith(2, 'branch', ['project:generated']);
    });

    it('reproduces exactly when ids and names are supplied', () => {
        const input = {
            id: 'project:known',
            name: '群山纪元',
            rootBranchId: 'branch:known',
            rootBranchName: '原初世界线',
        };

        expect(createEmptyWorldProject(input)).toEqual(createEmptyWorldProject(input));
    });
});

describe('project fixtures', () => {
    it('returns isolated arrays for every test', () => {
        const first = makeEmptyProjectFixture();
        const second = makeEmptyProjectFixture();

        first.countries.push({ id: 'country:test', name: '测试国', color: '#0072B2' });
        first.branches[0]!.events.push({
            id: 'event:test',
            at: { year: 1 },
            order: 0,
            title: '测试事件',
            tags: [],
            relatedCountryIds: [],
            changes: [],
        });

        expect(second.countries).toEqual([]);
        expect(second.branches[0]!.events).toEqual([]);
    });
});
