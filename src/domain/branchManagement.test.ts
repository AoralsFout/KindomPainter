import { describe, expect, it } from 'vitest';
import { makeEmptyProjectFixture } from './testing/projectFixtures';
import { createBranch, renameBranch } from './branchManagement';

const event = (id: string, year: number, order = 0) => ({
    id, at: { year }, order, title: id, tags: [], relatedCountryIds: [], changes: [],
});

describe('branch management', () => {
    it('creates a branch from an exact event without changing the source', () => {
        const project = makeEmptyProjectFixture({ branches: [{
            id: 'branch:root', name: '主线', events: [event('event:a', 10), event('event:b', 10, 1)],
        }] });

        const result = createBranch({
            project,
            sourceBranchId: 'branch:root',
            forkAt: { year: 10 },
            forkAfterEventId: 'event:a',
            name: '北境未统一',
            branchId: 'branch:north',
        });

        expect(result.branch).toEqual({
            id: 'branch:north',
            name: '北境未统一',
            parent: { branchId: 'branch:root', forkAt: { year: 10 }, forkAfterEventId: 'event:a' },
            events: [],
        });
        expect(project.branches).toHaveLength(1);
        expect(result.project.branches[0]).toEqual(project.branches[0]);
    });

    it('renames branches while rejecting empty and duplicate names', () => {
        const project = makeEmptyProjectFixture({ branches: [
            { id: 'branch:root', name: '主线', events: [] },
            { id: 'branch:child', name: '支线', parent: { branchId: 'branch:root', forkAt: { year: 0 } }, events: [] },
        ] });

        expect(renameBranch(project, 'branch:child', '  北境   分支  ').branches[1]!.name)
            .toBe('北境 分支');
        expect(() => renameBranch(project, 'branch:child', '主线')).toThrow('已存在');
        expect(() => renameBranch(project, 'branch:child', '   ')).toThrow('不能为空');
    });
});
