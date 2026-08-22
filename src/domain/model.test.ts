import { describe, expect, expectTypeOf, it } from 'vitest';
import {
    PROJECT_VERSION,
    type TimelineEvent,
    type TerritoryOverlayChange,
    type WorldChange,
    type WorldProject,
} from './model';
import { createDefaultTerrainConfig } from './terrain';

const territoryChange: TerritoryOverlayChange = {
    type: 'territory-overlay',
    targetCountryId: 'country-1',
    sourceComponentId: 'component-1',
    stroke: [
        { u: 0.25, v: 0.4 },
        { u: 0.4, v: 0.55 },
    ],
    affectedCells: {
        encoding: 'rle-v1',
        runs: [{ start: 42, length: 8 }],
    },
};

const foundationEvent: TimelineEvent = {
    id: 'event-1',
    at: { year: 100 },
    order: 0,
    title: '阿尔达建国',
    tags: ['建国'],
    relatedCountryIds: ['country-1'],
    changes: [territoryChange],
};

describe('version 1 world model', () => {
    it('represents a serializable project with a precise branch point', () => {
        const project = {
            version: PROJECT_VERSION,
            id: 'project-1',
            name: '群山纪元',
            terrain: createDefaultTerrainConfig('model-test'),
            countries: [
                { id: 'country-1', name: '阿尔达', color: '#c65353', archived: true },
            ],
            branches: [
                { id: 'root', name: '主世界线', events: [foundationEvent] },
                {
                    id: 'branch-1',
                    name: '北境未统一',
                    parent: {
                        branchId: 'root',
                        forkAt: { year: 100 },
                        forkAfterEventId: 'event-1',
                    },
                    events: [],
                },
            ],
            rootBranchId: 'root',
        } satisfies WorldProject;

        expect(JSON.parse(JSON.stringify(project))).toEqual(project);
        expectTypeOf(project).toMatchTypeOf<WorldProject>();
    });

    it('uses a discriminated union for every world change', () => {
        const change: WorldChange = territoryChange;

        expect(change.type).toBe('territory-overlay');
        expectTypeOf(change).toMatchTypeOf<WorldChange>();
    });
});
