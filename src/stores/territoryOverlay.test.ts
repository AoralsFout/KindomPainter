import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { makeEmptyProjectFixture } from '@/domain/testing/projectFixtures';
import { encodeTerritoryCellSet } from '@/territory/cellSet';
import { territoryTerrainConfigKey, type TerritoryDerivedData } from '@/territory/derivedData';
import type { TerritoryDerivedDataGenerator } from '@/territory/derivedDataGenerator';
import { TERRITORY_GRID_CELL_COUNT, TERRITORY_GRID_HEIGHT, TERRITORY_GRID_WIDTH } from '@/territory/gridConfig';
import { territoryCellCenterPoint, territoryCellIndex } from '@/territory/gridCoordinates';
import { calculateTerritoryOverlayCandidate } from '@/territory/overlayCandidate';
import { replayTerritoryOwnership } from '@/territory/ownershipReplay';
import { useProjectStore } from './project';
import { useTerritoryDerivedStore } from './territoryDerived';
import { useTerritoryOverlayStore } from './territoryOverlay';

const countries = [
    { id: 'country:a', name: '甲国', color: '#0072B2' },
    { id: 'country:b', name: '乙国', color: '#D55E00' },
];

function rectangle(minX: number, maxX: number, minY: number, maxY: number): number[] {
    const cells: number[] = [];
    for (let row = minY; row <= maxY; row++) for (let column = minX; column <= maxX; column++) cells.push(territoryCellIndex(column, row));
    return cells;
}

function projectFixture() {
    const events = [
        { id: 'event:a', at: { year: 0 }, order: 0, title: '甲国建立', tags: [], relatedCountryIds: ['country:a'], changes: [{ type: 'territory-overlay' as const, targetCountryId: 'country:a', sourceComponentId: 'foundation:a', stroke: [{ u: .1, v: .1 }, { u: .2, v: .2 }], affectedCells: encodeTerritoryCellSet(rectangle(100, 200, 90, 110)) }] },
        { id: 'event:b', at: { year: 0 }, order: 1, title: '乙国建立', tags: [], relatedCountryIds: ['country:b'], changes: [{ type: 'territory-overlay' as const, targetCountryId: 'country:b', sourceComponentId: 'foundation:b', stroke: [{ u: .2, v: .2 }, { u: .3, v: .3 }], affectedCells: encodeTerritoryCellSet(rectangle(140, 160, 125, 140)) }] },
    ];
    return makeEmptyProjectFixture({ countries, branches: [{ id: 'branch:root', name: '主世界线', events }] });
}

function fullLandData(projectStore: ReturnType<typeof useProjectStore>): TerritoryDerivedData {
    const bits = new Uint8Array(Math.ceil(TERRITORY_GRID_CELL_COUNT / 8));
    bits.fill(0xff);
    return {
        terrainKey: territoryTerrainConfigKey(projectStore.project.terrain),
        landMask: { width: TERRITORY_GRID_WIDTH, height: TERRITORY_GRID_HEIGHT, cellCount: TERRITORY_GRID_CELL_COUNT, landCellCount: TERRITORY_GRID_CELL_COUNT, bits },
        landComponents: { width: TERRITORY_GRID_WIDTH, height: TERRITORY_GRID_HEIGHT, cellCount: TERRITORY_GRID_CELL_COUNT, labels: new Uint32Array(0), components: [] },
    };
}

describe('territory overlay store', () => {
    beforeEach(() => setActivePinia(createPinia()));

    it('commits a revalidated preview with optional metadata and clears transient state', async () => {
        const projectStore = useProjectStore();
        projectStore.replaceProject(projectFixture());
        projectStore.setCurrentDate({ year: 120 });
        const derivedStore = useTerritoryDerivedStore();
        const data = fullLandData(projectStore);
        const generator: TerritoryDerivedDataGenerator = { generate: async () => data };
        derivedStore.start(generator);
        await vi.waitFor(() => expect(derivedStore.status).toBe('ready'));
        const store = useTerritoryOverlayStore();
        store.beginOverlay('country:a');
        const candidate = calculateTerritoryOverlayCandidate({
            landMask: data.landMask,
            ownership: replayTerritoryOwnership(countries, projectStore.activeBranch!.events, projectStore.currentDate),
            targetCountryId: 'country:a',
            stroke: [territoryCellCenterPoint(120, 110), territoryCellCenterPoint(120, 160), territoryCellCenterPoint(180, 160), territoryCellCenterPoint(180, 110)],
        });
        expect(candidate.status).toBe('valid');
        if (candidate.status !== 'valid') return;
        store.showCandidatePreview(candidate, data.terrainKey);
        store.title = '北境推进';
        store.description = '跨越旧边界';
        store.tagsText = '战争，边境';

        const result = store.commitOverlay();

        expect(result.status).toBe('committed');
        expect(projectStore.activeBranch?.events.at(-1)).toMatchObject({ title: '北境推进', description: '跨越旧边界', tags: ['战争', '边境'] });
        expect(store.phase).toBe('idle');
        expect(store.candidate).toBeNull();
        derivedStore.dispose();
    });

    it('cancels drawing without changing project history', () => {
        const projectStore = useProjectStore();
        projectStore.replaceProject(projectFixture());
        const store = useTerritoryOverlayStore();
        const before = JSON.stringify(projectStore.project);
        store.beginOverlay('country:a');
        store.beginStroke();
        store.cancelOverlay();
        expect(JSON.stringify(projectStore.project)).toBe(before);
        expect(store.phase).toBe('idle');
    });
});
