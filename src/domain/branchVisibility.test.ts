import { describe, expect, it } from 'vitest';
import type { TimelineEvent, WorldBranch } from './model';
import { makeEmptyProjectFixture } from './testing/projectFixtures';
import { countOwnAndInheritedEvents, resolveVisibleBranchEvents } from './branchVisibility';

const event = (id: string, year: number, order: number): TimelineEvent => ({
    id,
    at: { year },
    order,
    title: id,
    tags: [],
    relatedCountryIds: [],
    changes: [],
});

describe('branch event visibility', () => {
    it('inherits the parent through the whole fork year and isolates later events', () => {
        const branches: WorldBranch[] = [
            { id: 'branch:root', name: '主线', events: [event('event:a', 10, 0), event('event:b', 20, 0), event('event:c', 30, 0)] },
            { id: 'branch:child', name: '支线', parent: { branchId: 'branch:root', forkAt: { year: 20 } }, events: [event('event:d', 25, 0)] },
        ];
        const project = makeEmptyProjectFixture({ branches });

        expect(resolveVisibleBranchEvents(project, 'branch:child').map(({ id }) => id))
            .toEqual(['event:a', 'event:b', 'event:d']);
        expect(countOwnAndInheritedEvents(project, 'branch:child'))
            .toEqual({ own: 1, inherited: 2, total: 3 });
    });

    it('can fork after one exact event in a year and appends child events after it', () => {
        const branches: WorldBranch[] = [
            { id: 'branch:root', name: '主线', events: [event('event:a', 20, 0), event('event:b', 20, 1)] },
            { id: 'branch:child', name: '支线', parent: { branchId: 'branch:root', forkAt: { year: 20 }, forkAfterEventId: 'event:a' }, events: [event('event:c', 20, 0)] },
        ];
        const visible = resolveVisibleBranchEvents(makeEmptyProjectFixture({ branches }), 'branch:child');

        expect(visible.map(({ id }) => id)).toEqual(['event:a', 'event:c']);
        expect(visible.map(({ order }) => order)).toEqual([0, 1]);
    });

    it('resolves multiple branch levels without leaking sibling history', () => {
        const branches: WorldBranch[] = [
            { id: 'branch:root', name: '主线', events: [event('event:root-10', 10, 0), event('event:root-40', 40, 0)] },
            { id: 'branch:left', name: '左线', parent: { branchId: 'branch:root', forkAt: { year: 10 } }, events: [event('event:left-20', 20, 0), event('event:left-50', 50, 0)] },
            { id: 'branch:right', name: '右线', parent: { branchId: 'branch:root', forkAt: { year: 10 } }, events: [event('event:right-20', 20, 0)] },
            { id: 'branch:grandchild', name: '孙线', parent: { branchId: 'branch:left', forkAt: { year: 20 } }, events: [event('event:grandchild-30', 30, 0)] },
        ];
        const visible = resolveVisibleBranchEvents(
            makeEmptyProjectFixture({ branches }),
            'branch:grandchild',
        );

        expect(visible.map(({ id }) => id)).toEqual([
            'event:root-10',
            'event:left-20',
            'event:grandchild-30',
        ]);
    });

    it('rejects cycles, invalid exact forks and events before the fork', () => {
        const cyclic = makeEmptyProjectFixture({ branches: [
            { id: 'branch:a', name: '甲', parent: { branchId: 'branch:b', forkAt: { year: 0 } }, events: [] },
            { id: 'branch:b', name: '乙', parent: { branchId: 'branch:a', forkAt: { year: 0 } }, events: [] },
        ], rootBranchId: 'branch:a' });
        expect(() => resolveVisibleBranchEvents(cyclic, 'branch:a')).toThrow('形成循环');

        const invalidFork = makeEmptyProjectFixture({ branches: [
            { id: 'branch:root', name: '主线', events: [event('event:a', 10, 0)] },
            { id: 'branch:child', name: '支线', parent: { branchId: 'branch:root', forkAt: { year: 10 }, forkAfterEventId: 'event:missing' }, events: [] },
        ] });
        expect(() => resolveVisibleBranchEvents(invalidFork, 'branch:child')).toThrow('不可见');

        const early = makeEmptyProjectFixture({ branches: [
            { id: 'branch:root', name: '主线', events: [] },
            { id: 'branch:child', name: '支线', parent: { branchId: 'branch:root', forkAt: { year: 10 } }, events: [event('event:early', 9, 0)] },
        ] });
        expect(() => resolveVisibleBranchEvents(early, 'branch:child')).toThrow('早于分叉点');
    });
});
