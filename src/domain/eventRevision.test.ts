import { describe, expect, it } from 'vitest';
import { makeEmptyProjectFixture } from './testing/projectFixtures';
import { appendEventRevision } from './eventRevision';
import { validateWorldProject } from './codec';

const original = { id: 'event:original', at: { year: 100 }, order: 0, title: '旧边界', tags: ['边境'], relatedCountryIds: [], changes: [] };
function project() { return makeEmptyProjectFixture({ branches: [{ id: 'branch:root', name: '主世界线', events: [original] }] }); }

describe('immutable event revision policy', () => {
    it('appends a later linked event and preserves the original byte-for-byte', () => {
        const source = project();
        const before = JSON.stringify(source);
        const commit = appendEventRevision({ project: source, branchId: 'branch:root', at: { year: 100 }, originalEventId: original.id, reason: '边界资料更正', eventId: 'event:revision' });
        expect(JSON.stringify(source)).toBe(before);
        expect(commit.project.branches[0]!.events[0]).toEqual(original);
        expect(commit.event).toMatchObject({ order: 1, title: '修订：旧边界', tags: ['修订'], revision: { ofEventId: original.id, reason: '边界资料更正' } });
    });

    it('rejects revisions before the original and references outside the branch', () => {
        const source = project();
        expect(() => appendEventRevision({ project: source, branchId: 'branch:root', at: { year: 99 }, originalEventId: original.id })).toThrow('不能早于');
        expect(() => appendEventRevision({ project: source, branchId: 'branch:root', at: { year: 101 }, originalEventId: 'event:missing' })).toThrow('不存在');
    });

    it('codec rejects self, missing and backward revision links', () => {
        const self = { ...original, revision: { ofEventId: original.id } };
        expect(validateWorldProject(makeEmptyProjectFixture({ branches: [{ id: 'branch:root', name: '主世界线', events: [self] }] })).valid).toBe(false);
        const backward = { ...original, revision: { ofEventId: 'event:later' } };
        const later = { ...original, id: 'event:later', order: 1 };
        expect(validateWorldProject(makeEmptyProjectFixture({ branches: [{ id: 'branch:root', name: '主世界线', events: [backward, later] }] })).valid).toBe(false);
    });
});
