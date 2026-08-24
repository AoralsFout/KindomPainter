import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import type { WorldBranch } from '@/domain/model';
import { replayWorldContent } from '@/domain/contentReplay';
import { makeEmptyProjectFixture } from '@/domain/testing/projectFixtures';
import { useProjectStore } from './project';

describe('project store', () => {
    beforeEach(() => {
        setActivePinia(createPinia());
    });
    afterEach(() => vi.useRealTimers());

    it('starts from a serializable empty project and its root branch', () => {
        const store = useProjectStore();

        expect(store.project.countries).toEqual([]);
        expect(store.activeBranch?.id).toBe(store.project.rootBranchId);
        expect(() => JSON.stringify(store.project)).not.toThrow();
    });

    it('switches branches without putting session state into the project file', () => {
        const store = useProjectStore();
        const alternate: WorldBranch = {
            id: 'branch:alternate',
            name: '另一条世界线',
            parent: { branchId: 'branch:root', forkAt: { year: 100 } },
            events: [],
        };
        const project = makeEmptyProjectFixture({
            branches: [
                { id: 'branch:root', name: '主世界线', events: [] },
                alternate,
            ],
        });
        store.replaceProject(project);

        store.selectBranch(alternate.id);

        expect(store.activeBranch).toEqual(alternate);
        expect(JSON.parse(JSON.stringify(store.project))).not.toHaveProperty('activeBranchId');
        expect(JSON.parse(JSON.stringify(store.project))).not.toHaveProperty('currentDate');
    });

    it('exposes inherited events through the active branch timeline', () => {
        const store = useProjectStore();
        store.replaceProject(makeEmptyProjectFixture({ branches: [
            { id: 'branch:root', name: '主线', events: [
                { id: 'event:past', at: { year: 10 }, order: 0, title: '共同历史', tags: [], relatedCountryIds: [], changes: [] },
                { id: 'event:future', at: { year: 30 }, order: 0, title: '主线未来', tags: [], relatedCountryIds: [], changes: [] },
            ] },
            { id: 'branch:child', name: '支线', parent: { branchId: 'branch:root', forkAt: { year: 10 } }, events: [
                { id: 'event:child', at: { year: 20 }, order: 0, title: '支线未来', tags: [], relatedCountryIds: [], changes: [] },
            ] },
        ] }));

        store.selectBranch('branch:child');

        expect(store.visibleEvents.map(({ id }) => id)).toEqual(['event:past', 'event:child']);
        expect(store.jumpToEvent('event:past')).toBeUndefined();
        expect(store.currentEventId).toBe('event:past');
        expect(() => store.jumpToEvent('event:future')).toThrow('当前世界线不存在事件');
    });

    it('creates, switches and renames a branch from the exact cursor', () => {
        const store = useProjectStore();
        store.replaceProject(makeEmptyProjectFixture({ branches: [{
            id: 'branch:root', name: '主线', events: [
                { id: 'event:a', at: { year: 10 }, order: 0, title: '分叉事件', tags: [], relatedCountryIds: [], changes: [] },
            ],
        }] }));
        store.jumpToEvent('event:a');

        const branch = store.createBranchFromCursor('另一种未来', 'branch:future');

        expect(branch.parent).toEqual({
            branchId: 'branch:root',
            forkAt: { year: 10 },
            forkAfterEventId: 'event:a',
        });
        expect(store.activeBranchId).toBe('branch:future');
        expect(store.visibleEvents.map(({ id }) => id)).toEqual(['event:a']);
        expect(store.project.branches[0]!.events).toHaveLength(1);

        store.renameActiveBranch('新未来');
        expect(store.activeBranch?.name).toBe('新未来');
    });

    it('does not change context when a branch or date is invalid', () => {
        const store = useProjectStore();
        const originalBranchId = store.activeBranchId;
        const originalDate = { ...store.currentDate };

        expect(() => store.selectBranch('branch:missing')).toThrow('分支不存在');
        expect(() => store.setCurrentDate({ year: 1.5 })).toThrow('年份必须是安全整数');
        expect(store.activeBranchId).toBe(originalBranchId);
        expect(store.currentDate).toEqual(originalDate);
    });

    it('resets editing context when replacing the project', () => {
        const store = useProjectStore();
        store.setCurrentDate({ year: -800 });

        const next = makeEmptyProjectFixture({
            id: 'project:next',
            rootBranchId: 'branch:next-root',
            branches: [{ id: 'branch:next-root', name: '新主线', events: [] }],
        });
        store.replaceProject(next);

        expect(store.activeBranchId).toBe('branch:next-root');
        expect(store.currentDate).toEqual({ year: 0 });
    });

    it('applies a validated terrain configuration without resetting context', () => {
        const store = useProjectStore();
        store.setCurrentDate({ year: 240 });

        store.replaceTerrainConfig({ ...store.project.terrain, seed: 'confirmed-seed' });

        expect(store.project.terrain.seed).toBe('confirmed-seed');
        expect(store.currentDate).toEqual({ year: 240 });
    });

    it('rejects an invalid terrain configuration without changing the project', () => {
        const store = useProjectStore();
        const originalTerrain = store.project.terrain;

        expect(() => store.replaceTerrainConfig({
            ...originalTerrain,
            seaLevel: 2,
        })).toThrow('无法应用无效地形配置');
        expect(store.project.terrain).toEqual(originalTerrain);
    });

    it('undoes and redoes project commands without adding timeline events', () => {
        const store = useProjectStore();
        const originalSeed = store.project.terrain.seed;
        store.replaceTerrainConfig({ ...store.project.terrain, seed: 'undoable-seed' });

        expect(store.canUndo).toBe(true);
        expect(store.project.branches[0]!.events).toHaveLength(0);
        expect(store.undo()).toBe(true);
        expect(store.project.terrain.seed).toBe(originalSeed);
        expect(store.project.branches[0]!.events).toHaveLength(0);
        expect(store.redo()).toBe(true);
        expect(store.project.terrain.seed).toBe('undoable-seed');
    });

    it('records content disappearance as an undoable event at the current year', () => {
        const store = useProjectStore();
        const facility = store.commitFacility({
            name: '旧城', icon: 'city', color: '#d96f4b', size: 0.1,
            position: { u: 0.5, v: 0.5 }, facilityId: 'facility:old', eventId: 'event:create',
        });
        store.setCurrentDate({ year: 20 });

        const event = store.commitContentRemoval({
            kind: 'facility', entityId: facility.id, eventId: 'event:remove',
        });

        expect(event.title).toBe('设施消失：旧城');
        expect(replayWorldContent(store.visibleEvents, { year: 19 }).facilities).toHaveLength(1);
        expect(replayWorldContent(store.visibleEvents, { year: 20 }).facilities).toHaveLength(0);
        expect(store.undo()).toBe(true);
        expect(replayWorldContent(store.visibleEvents, { year: 20 }).facilities).toHaveLength(1);
        expect(store.redo()).toBe(true);
        expect(replayWorldContent(store.visibleEvents, { year: 20 }).facilities).toHaveLength(0);
    });

    it('records a validated country rename without changing editing context', () => {
        const store = useProjectStore();
        store.replaceProject(makeEmptyProjectFixture({
            countries: [{ id: 'country:a', name: '甲国', color: '#0072B2' }],
        }));
        store.setCurrentDate({ year: 240 });

        const event = store.replaceCountryDetails('country:a', { name: '新甲国', notes: '山海之间' });

        expect(store.project.countries[0]).toMatchObject({
            initialName: '甲国',
            name: '新甲国',
            notes: '山海之间',
        });
        expect(event).toMatchObject({ at: { year: 240 }, title: '甲国更名为新甲国' });
        expect(store.currentDate).toEqual({ year: 240 });
        expect(store.activeBranchId).toBe('branch:root');
    });

    it('requires returning from an exact event cursor to year end before renaming', () => {
        const store = useProjectStore();
        store.replaceProject(makeEmptyProjectFixture({
            countries: [{ id: 'country:a', name: '甲国', color: '#0072B2' }],
            branches: [{ id: 'branch:root', name: '主世界线', events: [{
                id: 'event:a', at: { year: 10 }, order: 0, title: '事件', tags: [], relatedCountryIds: [], changes: [],
            }] }],
        }));
        store.jumpToEvent('event:a');

        expect(() => store.replaceCountryDetails('country:a', { name: '新甲国' }))
            .toThrow('回到该年份末');
    });

    it('archives and restores a country without resetting editing context', () => {
        const store = useProjectStore();
        store.replaceProject(makeEmptyProjectFixture({
            countries: [{ id: 'country:a', name: '甲国', color: '#0072B2' }],
        }));
        store.setCurrentDate({ year: 240 });

        store.setCountryArchiveStatus('country:a', true);
        expect(store.project.countries[0]?.archived).toBe(true);
        expect(store.currentDate).toEqual({ year: 240 });

        store.setCountryArchiveStatus('country:a', false);
        expect(store.project.countries[0]).not.toHaveProperty('archived');
        expect(store.activeBranchId).toBe('branch:root');
    });

    it('jumps and steps through same-year events with an exact session cursor', () => {
        const store = useProjectStore();
        const makeEvent = (id: string, year: number, order: number) => ({
            id, at: { year }, order, title: id, tags: [], relatedCountryIds: [], changes: [],
        });
        store.replaceProject(makeEmptyProjectFixture({
            branches: [{ id: 'branch:root', name: '主世界线', events: [
                makeEvent('event:second', 10, 1),
                makeEvent('event:first', 10, 0),
                makeEvent('event:later', 20, 0),
            ] }],
        }));
        store.setCurrentDate({ year: 9 });

        expect(store.stepTimeline(1)?.id).toBe('event:first');
        expect(store.currentDate).toEqual({ year: 10 });
        expect(store.currentEventId).toBe('event:first');
        expect(store.stepTimeline(1)?.id).toBe('event:second');
        expect(store.stepTimeline(1)?.id).toBe('event:later');
        expect(store.stepTimeline(-1)?.id).toBe('event:second');

        store.setCurrentDate({ year: 10 });
        expect(store.currentEventId).toBeNull();
        expect(store.stepTimeline(-1)?.id).toBe('event:second');
        expect(() => store.jumpToEvent('event:missing')).toThrow('不存在');
    });

    it('plays, pauses, resumes and changes speed without skipping event state', () => {
        vi.useFakeTimers();
        const store = useProjectStore();
        const makeEvent = (id: string, year: number, order: number) => ({ id, at: { year }, order, title: id, tags: [], relatedCountryIds: [], changes: [] });
        store.replaceProject(makeEmptyProjectFixture({ branches: [{ id: 'branch:root', name: '主世界线', events: [makeEvent('event:a', 10, 0), makeEvent('event:b', 20, 0)] }] }));
        store.setCurrentDate({ year: 9 });

        expect(store.playTimeline()).toBe(true);
        vi.advanceTimersByTime(1000);
        expect(store.currentEventId).toBe('event:a');
        store.pauseTimeline();
        vi.advanceTimersByTime(5000);
        expect(store.currentEventId).toBe('event:a');

        store.setPlaybackSpeed(2);
        store.playTimeline();
        vi.advanceTimersByTime(500);
        expect(store.currentEventId).toBe('event:b');
        vi.advanceTimersByTime(500);
        expect(store.isTimelinePlaying).toBe(false);
        expect(store.currentEventId).toBeNull();
        expect(store.currentDate).toEqual({ year: 20 });
        expect(store.playTimeline()).toBe(false);
        expect(() => store.setPlaybackSpeed(3 as 1)).toThrow('播放速度');
    });
});
