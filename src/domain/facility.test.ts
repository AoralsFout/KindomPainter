import { describe, expect, it } from 'vitest';
import { makeEmptyProjectFixture } from './testing/projectFixtures';
import { appendFacility } from './facility';
import { replayWorldContent } from './contentReplay';

describe('facility history', () => {
    it('places a named facility at a dated surface position and replays it', () => {
        const project = makeEmptyProjectFixture();
        const commit = appendFacility({
            project, branchId: 'branch:root', at: { year: 20 }, kind: 'capital', name: '  星辉 城  ', position: { u: 0.3, v: 0.7 }, facilityId: 'facility:a', eventId: 'event:a',
        });

        expect(commit.facility).toMatchObject({ id: 'facility:a', kind: 'capital', name: '星辉 城', position: { u: 0.3, v: 0.7 } });
        expect(replayWorldContent(commit.project.branches[0]!.events, { year: 19 }).facilities).toEqual([]);
        expect(replayWorldContent(commit.project.branches[0]!.events, { year: 20 }).facilities).toEqual([commit.facility]);
        expect(project.branches[0]!.events).toEqual([]);
    });

    it('rejects empty names and positions outside the map', () => {
        const base = { project: makeEmptyProjectFixture(), branchId: 'branch:root', at: { year: 0 }, kind: 'city' as const, name: '城市', position: { u: 0.5, v: 0.5 } };
        expect(() => appendFacility({ ...base, name: ' ' })).toThrow('不能为空');
        expect(() => appendFacility({ ...base, position: { u: 1.1, v: 0.5 } })).toThrow('归一化范围');
    });
});
