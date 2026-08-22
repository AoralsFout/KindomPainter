import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { COUNTRY_COLOR_PALETTE } from '@/domain/identity';
import { makeEmptyProjectFixture } from '@/domain/testing/projectFixtures';
import { useCountryCreationStore } from './countryCreation';
import { useProjectStore } from './project';
import { useTerritoryPreviewStore, type ValidNewCountryCandidate } from './territoryPreview';
import { TERRITORY_GRID_CELL_COUNT } from '@/territory/gridConfig';
import { territoryTerrainConfigKey } from '@/territory/derivedData';
import { replayTerritoryOwnership } from '@/territory/ownershipReplay';

function fakeCandidate(): ValidNewCountryCandidate {
    const previewBits = new Uint8Array(TERRITORY_GRID_CELL_COUNT / 8);
    previewBits[0] = 0b11;
    return {
        status: 'valid',
        sourceComponentId: 'component:country:unclaimed:0',
        sourceComponentFirstCellIndex: 0,
        sourceComponentCellCount: 100,
        stroke: Object.freeze([
            { u: 0.1, v: 0.1 },
            { u: 0.2, v: 0.1 },
            { u: 0.2, v: 0.2 },
        ]),
        cells: new Uint32Array([0, 1]),
        landCellCount: 1,
        waterCellCount: 1,
        previewBits,
        affectedCells: { encoding: 'rle-v1', runs: [{ start: 0, length: 2 }] },
    };
}

describe('country creation store', () => {
    beforeEach(() => {
        setActivePinia(createPinia());
    });

    it('assigns the least-used palette color without creating a project entity', () => {
        const projectStore = useProjectStore();
        projectStore.replaceProject(makeEmptyProjectFixture({
            countries: [
                { id: 'country:first', name: '甲国', color: COUNTRY_COLOR_PALETTE[0] },
            ],
        }));
        const store = useCountryCreationStore();
        const projectBefore = JSON.stringify(projectStore.project);

        store.beginNaming();

        expect(store.phase).toBe('naming');
        expect(store.targetColor).toBe(COUNTRY_COLOR_PALETTE[1]);
        expect(store.pendingCountry).toBeNull();
        expect(JSON.stringify(projectStore.project)).toBe(projectBefore);
    });

    it('does not reset entered naming state when the active country tool is clicked again', () => {
        const store = useCountryCreationStore();
        store.beginNaming();
        store.updateDraftName('保留中的名称');

        store.beginNaming();

        expect(store.phase).toBe('naming');
        expect(store.draftName).toBe('保留中的名称');
    });

    it('normalizes a valid name and enters drawing without changing the project', () => {
        const projectStore = useProjectStore();
        const store = useCountryCreationStore();
        const projectBefore = JSON.stringify(projectStore.project);
        store.beginNaming();
        store.updateDraftName('  星海共和国  ');

        const result = store.confirmName();

        expect(result.status).toBe('ready');
        if (result.status !== 'ready') return;
        expect(result.country).toMatchObject({
            name: '星海共和国',
            color: COUNTRY_COLOR_PALETTE[0],
        });
        expect(result.country.id).toMatch(/^country:/);
        expect(store.phase).toBe('drawing');
        expect(store.pendingCountry).toBe(result.country);
        expect(JSON.stringify(projectStore.project)).toBe(projectBefore);
    });

    it('keeps the naming dialog open and reports duplicate names', () => {
        const projectStore = useProjectStore();
        projectStore.replaceProject(makeEmptyProjectFixture({
            countries: [{ id: 'country:arda', name: 'Arda', color: '#0072B2' }],
        }));
        const store = useCountryCreationStore();
        store.beginNaming();
        store.updateDraftName(' ＡＲＤＡ ');

        expect(store.confirmName()).toEqual({
            status: 'invalid',
            message: '国家名称“ARDA”已存在',
        });
        expect(store.phase).toBe('naming');
        expect(store.validationMessage).toContain('已存在');
        expect(store.pendingCountry).toBeNull();
    });

    it('cancels from naming or drawing without mutating project data', () => {
        const projectStore = useProjectStore();
        const store = useCountryCreationStore();
        const projectBefore = JSON.stringify(projectStore.project);
        store.beginNaming();
        store.cancelCreation();
        expect(store.phase).toBe('idle');

        store.beginNaming();
        store.updateDraftName('群山王国');
        store.confirmName();
        store.cancelCreation();

        expect(store.phase).toBe('idle');
        expect(store.pendingCountry).toBeNull();
        expect(store.targetColor).toBe('');
        expect(JSON.stringify(projectStore.project)).toBe(projectBefore);
    });

    it('moves a valid drawing into preview and can retry without project changes', () => {
        const projectStore = useProjectStore();
        const store = useCountryCreationStore();
        const previewStore = useTerritoryPreviewStore();
        const projectBefore = JSON.stringify(projectStore.project);
        store.beginNaming();
        store.updateDraftName('预览国');
        store.confirmName();

        store.showCandidatePreview(fakeCandidate(), 'terrain:v1');

        expect(store.phase).toBe('preview');
        expect(previewStore.activePreview?.targetColor).toBe(store.pendingCountry?.color);
        expect(previewStore.activePreview?.sourceTerrainKey).toBe('terrain:v1');
        expect(JSON.stringify(projectStore.project)).toBe(projectBefore);

        store.retryDrawing();
        expect(store.phase).toBe('drawing');
        expect(previewStore.activePreview).toBeNull();
        expect(JSON.stringify(projectStore.project)).toBe(projectBefore);
    });

    it('discards an active draft when another project is loaded', () => {
        const projectStore = useProjectStore();
        const store = useCountryCreationStore();
        store.beginNaming();
        store.updateDraftName('旧世界国家');

        projectStore.replaceProject(makeEmptyProjectFixture({ id: 'project:replacement' }));

        expect(store.phase).toBe('idle');
        expect(store.draftName).toBe('');
    });

    it('commits the country and mixed land-water territory as one foundation event', () => {
        const projectStore = useProjectStore();
        const store = useCountryCreationStore();
        const previewStore = useTerritoryPreviewStore();
        projectStore.setCurrentDate({ year: 320 });
        const originalProject = projectStore.project;
        store.beginNaming();
        store.updateDraftName('海陆共和国');
        const named = store.confirmName();
        expect(named.status).toBe('ready');
        const candidate = fakeCandidate();
        store.showCandidatePreview(
            candidate,
            territoryTerrainConfigKey(projectStore.project.terrain),
        );

        const result = store.commitFoundation();

        expect(result.status).toBe('committed');
        if (result.status !== 'committed') return;
        expect(projectStore.project).not.toBe(originalProject);
        expect(originalProject.countries).toEqual([]);
        expect(originalProject.branches[0]!.events).toEqual([]);
        expect(projectStore.project.countries).toEqual([result.country]);
        expect(projectStore.activeBranch?.events).toEqual([result.event]);
        expect(result.event).toMatchObject({
            at: { year: 320 },
            order: 0,
            title: '海陆共和国建立',
            relatedCountryIds: [result.country.id],
        });
        expect(result.event.changes[0]).toMatchObject({
            type: 'territory-overlay',
            targetCountryId: result.country.id,
            sourceComponentId: candidate.sourceComponentId,
            affectedCells: candidate.affectedCells,
        });
        const ownership = replayTerritoryOwnership(
            projectStore.project.countries,
            projectStore.activeBranch!.events,
            projectStore.currentDate,
        );
        expect([...ownership.ownerIndexByCell.slice(0, 2)]).toEqual([1, 1]);
        expect(store.phase).toBe('idle');
        expect(store.pendingCountry).toBeNull();
        expect(previewStore.activePreview).toBeNull();

        const duplicate = store.commitFoundation();
        expect(duplicate).toEqual({ status: 'invalid', message: '当前没有可确认的建国预览' });
        expect(projectStore.project.countries).toHaveLength(1);
        expect(projectStore.activeBranch?.events).toHaveLength(1);
    });

    it('keeps a stale preview uncommitted when the year changes', () => {
        const projectStore = useProjectStore();
        const store = useCountryCreationStore();
        store.beginNaming();
        store.updateDraftName('旧年份草稿');
        store.confirmName();
        store.showCandidatePreview(
            fakeCandidate(),
            territoryTerrainConfigKey(projectStore.project.terrain),
        );

        projectStore.setCurrentDate({ year: 1 });
        const result = store.commitFoundation();

        expect(result).toEqual({
            status: 'invalid',
            message: '项目、世界线或年份已变化，请重新圈选',
        });
        expect(store.phase).toBe('preview');
        expect(store.drawingError).toContain('年份已变化');
        expect(projectStore.project.countries).toEqual([]);
        expect(projectStore.activeBranch?.events).toEqual([]);
    });

    it('rejects inconsistent preview data without partially creating a country', () => {
        const projectStore = useProjectStore();
        const store = useCountryCreationStore();
        store.beginNaming();
        store.updateDraftName('损坏候选');
        store.confirmName();
        const candidate = { ...fakeCandidate(), waterCellCount: 2 };
        store.showCandidatePreview(
            candidate,
            territoryTerrainConfigKey(projectStore.project.terrain),
        );

        expect(store.commitFoundation()).toEqual({
            status: 'invalid',
            message: '领土预览的水陆统计已失效，请重新圈选',
        });
        expect(projectStore.project.countries).toEqual([]);
        expect(projectStore.activeBranch?.events).toEqual([]);
    });
});
