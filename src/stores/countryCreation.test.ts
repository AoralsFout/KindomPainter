import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { COUNTRY_COLOR_PALETTE } from '@/domain/identity';
import { makeEmptyProjectFixture } from '@/domain/testing/projectFixtures';
import { useCountryCreationStore } from './countryCreation';
import { useProjectStore } from './project';
import { useTerritoryPreviewStore, type ValidNewCountryCandidate } from './territoryPreview';
import { TERRITORY_GRID_CELL_COUNT } from '@/territory/gridConfig';

function fakeCandidate(): ValidNewCountryCandidate {
    const previewBits = new Uint8Array(TERRITORY_GRID_CELL_COUNT / 8);
    previewBits[0] = 1;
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
        cells: new Uint32Array([0]),
        landCellCount: 1,
        waterCellCount: 0,
        previewBits,
        affectedCells: { encoding: 'rle-v1', runs: [{ start: 0, length: 1 }] },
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
});
