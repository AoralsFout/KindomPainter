import { describe, expect, it } from 'vitest';
import { makeEmptyProjectFixture } from './testing/projectFixtures';
import { appendFacility } from './facility';
import { replayWorldContent } from './contentReplay';

describe('facility history', () => {
    it('places a named facility at a dated surface position and replays it', () => {
        const project = makeEmptyProjectFixture();
        const commit = appendFacility({
            project, branchId: 'branch:root', at: { year: 20 }, icon: 'palace', color: '#AA55CC', size: 1.4, name: '  星辉 城  ', position: { u: 0.3, v: 0.7 }, facilityId: 'facility:a', eventId: 'event:a',
        });

        expect(commit.facility).toMatchObject({ id: 'facility:a', icon: 'palace', color: '#aa55cc', size: 1.4, name: '星辉 城', position: { u: 0.3, v: 0.7 } });
        expect(replayWorldContent(commit.project.branches[0]!.events, { year: 19 }).facilities).toEqual([]);
        expect(replayWorldContent(commit.project.branches[0]!.events, { year: 20 }).facilities).toEqual([commit.facility]);
        expect(project.branches[0]!.events).toEqual([]);

        const edited = appendFacility({
            project: commit.project, branchId: 'branch:root', at: { year: 30 },
            facilityId: 'facility:a', eventId: 'event:b', icon: 'palace', color: '#aa55cc',
            size: 0.4, name: '星辉 城', position: { u: 0.3, v: 0.7 },
        });
        expect(edited.event.title).toBe('编辑设施：星辉 城');
        expect(replayWorldContent(edited.project.branches[0]!.events, { year: 20 }).facilities[0]?.size).toBe(1.4);
        expect(replayWorldContent(edited.project.branches[0]!.events, { year: 30 }).facilities[0]?.size).toBe(0.4);
    });

    it('rejects empty names and positions outside the map', () => {
        const base = { project: makeEmptyProjectFixture(), branchId: 'branch:root', at: { year: 0 }, icon: 'city' as const, color: '#d96f4b', size: 1, name: '城市', position: { u: 0.5, v: 0.5 } };
        expect(() => appendFacility({ ...base, name: ' ' })).toThrow('不能为空');
        expect(() => appendFacility({ ...base, position: { u: 1.1, v: 0.5 } })).toThrow('归一化范围');
        expect(() => appendFacility({ ...base, color: 'red' })).toThrow('#RRGGBB');
        expect(() => appendFacility({ ...base, size: 0 })).toThrow('大于 0');
        expect(() => appendFacility({ ...base, size: -1 })).toThrow('大于 0');
        expect(() => appendFacility({ ...base, size: Number.POSITIVE_INFINITY })).toThrow('有限数值');
        expect(appendFacility({ ...base, size: 100 }).facility.size).toBe(100);
    });
});
