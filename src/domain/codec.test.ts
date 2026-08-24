import { describe, expect, it } from 'vitest';
import type { WorldProject } from './model';
import {
    decodeWorldProject,
    encodeWorldProject,
    validateWorldProject,
    WorldProjectCodecError,
} from './codec';
import { makeEmptyProjectFixture } from './testing/projectFixtures';
import { TERRITORY_GRID_CELL_COUNT } from '@/territory/gridConfig';

function projectWithTerritoryEvent(): WorldProject {
    const project = makeEmptyProjectFixture({
        countries: [{ id: 'country:arda', name: '阿尔达', color: '#0072B2' }],
    });
    project.branches[0]!.events.push({
        id: 'event:foundation',
        at: { year: 100 },
        order: 0,
        title: '阿尔达建国',
        tags: ['建国'],
        relatedCountryIds: ['country:arda'],
        changes: [{
            type: 'territory-overlay',
            targetCountryId: 'country:arda',
            sourceComponentId: 'component:unclaimed-mainland',
            stroke: [{ u: 0.2, v: 0.3 }, { u: 0.5, v: 0.6 }],
            affectedCells: { encoding: 'rle-v1', runs: [{ start: 12, length: 5 }] },
        }],
    });
    return project;
}

describe('world project codec', () => {
    it('round-trips a version 1 project without changing its history result', () => {
        const project = projectWithTerritoryEvent();
        project.countries[0]!.archived = true;

        expect(decodeWorldProject(encodeWorldProject(project))).toEqual(project);
    });

    it('accepts only the canonical true marker for an archived country', () => {
        const project = projectWithTerritoryEvent();
        const invalid = project.countries[0] as unknown as { archived: boolean };
        invalid.archived = false;

        const result = validateWorldProject(project);

        expect(result.valid).toBe(false);
        if (result.valid) return;
        expect(result.issues).toContainEqual({
            path: '$.countries[0].archived',
            message: '存在时必须为 true',
        });
    });

    it('separates malformed JSON from invalid project data', () => {
        expect(() => decodeWorldProject('{')).toThrowError(
            expect.objectContaining<Partial<WorldProjectCodecError>>({ code: 'invalid-json' }),
        );
        expect(() => decodeWorldProject('{}')).toThrowError(
            expect.objectContaining<Partial<WorldProjectCodecError>>({ code: 'invalid-project' }),
        );
    });

    it('reports an unsupported version clearly', () => {
        expect(() => decodeWorldProject(JSON.stringify({ version: 2 }))).toThrowError(
            expect.objectContaining<Partial<WorldProjectCodecError>>({
                code: 'unsupported-version',
                message: '不支持的项目版本：2（当前支持 1）',
            }),
        );
    });

    it('reports field paths for invalid normalized coordinates', () => {
        const project = projectWithTerritoryEvent();
        const change = project.branches[0]!.events[0]!.changes[0];
        if (change?.type !== 'territory-overlay') throw new Error('测试夹具缺少领土事件');
        change.stroke[0]!.u = 1.2;

        const result = validateWorldProject(project);

        expect(result.valid).toBe(false);
        if (result.valid) return;
        expect(result.issues).toContainEqual({
            path: '$.branches[0].events[0].changes[0].stroke[0].u',
            message: '必须是 0 到 1 之间的有限数字',
        });
    });

    it('does not export an invalid in-memory project', () => {
        const project = makeEmptyProjectFixture({ rootBranchId: 'branch:missing' });

        expect(() => encodeWorldProject(project)).toThrowError(
            expect.objectContaining<Partial<WorldProjectCodecError>>({ code: 'invalid-project' }),
        );
    });

    it('rejects invalid text placement and non-positive text sizes', () => {
        const project = makeEmptyProjectFixture();
        project.branches[0]!.events.push({
            id: 'event:text', at: { year: 0 }, order: 0, title: '损坏文字', tags: ['标注'], relatedCountryIds: [],
            changes: [{
                type: 'annotation-upsert',
                annotation: { id: 'annotation:text', kind: 'text', text: '损坏', position: { u: 0.5, v: 0.5 }, size: 0.1, placement: 'floating' },
            }],
        });
        const change = project.branches[0]!.events[0]!.changes[0];
        if (!change || change.type !== 'annotation-upsert' || change.annotation.kind !== 'text') throw new Error('测试夹具缺少文字标注');
        change.annotation.size = 0;
        (change.annotation as unknown as { placement: string }).placement = 'billboard';

        const result = validateWorldProject(project);

        expect(result.valid).toBe(false);
        if (result.valid) return;
        expect(result.issues).toEqual(expect.arrayContaining([
            expect.objectContaining({ path: expect.stringContaining('.size') }),
            expect.objectContaining({ path: expect.stringContaining('.placement') }),
        ]));
    });

    it('rejects territory runs that cross the fixed grid or are not canonical', () => {
        const outside = projectWithTerritoryEvent();
        const outsideChange = outside.branches[0]!.events[0]!.changes[0];
        if (outsideChange?.type !== 'territory-overlay') throw new Error('测试夹具缺少领土事件');
        outsideChange.affectedCells.runs = [{
            start: TERRITORY_GRID_CELL_COUNT - 1,
            length: 2,
        }];

        const adjacent = projectWithTerritoryEvent();
        const adjacentChange = adjacent.branches[0]!.events[0]!.changes[0];
        if (adjacentChange?.type !== 'territory-overlay') throw new Error('测试夹具缺少领土事件');
        adjacentChange.affectedCells.runs = [
            { start: 10, length: 2 },
            { start: 12, length: 1 },
        ];

        expect(validateWorldProject(outside)).toEqual(expect.objectContaining({ valid: false }));
        expect(validateWorldProject(adjacent)).toEqual(expect.objectContaining({ valid: false }));
    });

    it('rejects branch cycles and exact forks that are not visible in the parent', () => {
        const cyclic = makeEmptyProjectFixture({ branches: [
            { id: 'branch:root', name: '主线', parent: { branchId: 'branch:child', forkAt: { year: 0 } }, events: [] },
            { id: 'branch:child', name: '支线', parent: { branchId: 'branch:root', forkAt: { year: 0 } }, events: [] },
        ] });
        const invalidFork = makeEmptyProjectFixture({ branches: [
            { id: 'branch:root', name: '主线', events: [] },
            { id: 'branch:child', name: '支线', parent: { branchId: 'branch:root', forkAt: { year: 10 }, forkAfterEventId: 'event:missing' }, events: [] },
        ] });

        expect(validateWorldProject(cyclic)).toEqual(expect.objectContaining({ valid: false }));
        expect(validateWorldProject(invalidFork)).toEqual(expect.objectContaining({ valid: false }));
    });
});
