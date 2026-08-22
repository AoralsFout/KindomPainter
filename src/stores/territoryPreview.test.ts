import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { TERRITORY_GRID_CELL_COUNT } from '@/territory/gridConfig';
import type { ValidNewCountryCandidate } from './territoryPreview';
import { useProjectStore } from './project';
import { useTerritoryPreviewStore } from './territoryPreview';

function fakeCandidate(): ValidNewCountryCandidate {
    const previewBits = new Uint8Array(TERRITORY_GRID_CELL_COUNT / 8);
    previewBits[0] = 1;
    return {
        status: 'valid',
        sourceComponentId: 'component:country:unclaimed:0',
        sourceComponentFirstCellIndex: 0,
        sourceComponentCellCount: 10,
        stroke: Object.freeze([{ u: 0.1, v: 0.1 }, { u: 0.2, v: 0.2 }]),
        cells: new Uint32Array([0]),
        landCellCount: 1,
        waterCellCount: 0,
        previewBits,
        affectedCells: { encoding: 'rle-v1', runs: [{ start: 0, length: 1 }] },
    };
}

describe('territory preview store', () => {
    beforeEach(() => {
        setActivePinia(createPinia());
    });

    it('keeps candidate state outside the serializable project and normalizes its color', () => {
        const projectStore = useProjectStore();
        const previewStore = useTerritoryPreviewStore();
        const candidate = fakeCandidate();
        const projectBefore = JSON.stringify(projectStore.project);

        previewStore.showCandidatePreview(candidate, ' #56b4e9 ', 'terrain:v1');

        expect(previewStore.activePreview).toEqual({
            candidate,
            targetColor: '#56B4E9',
            sourceTerrainKey: 'terrain:v1',
        });
        expect(JSON.stringify(projectStore.project)).toBe(projectBefore);
    });

    it('cancels without mutating the candidate or project state', () => {
        const projectStore = useProjectStore();
        const previewStore = useTerritoryPreviewStore();
        const candidate = fakeCandidate();
        const bitsBefore = candidate.previewBits.slice();
        const projectBefore = JSON.stringify(projectStore.project);
        previewStore.showCandidatePreview(candidate, '#E69F00', 'terrain:v1');

        previewStore.cancelCandidatePreview();

        expect(previewStore.activePreview).toBeNull();
        expect(candidate.previewBits).toEqual(bitsBefore);
        expect(JSON.stringify(projectStore.project)).toBe(projectBefore);
    });

    it('rejects an invalid target color without replacing the active preview', () => {
        const store = useTerritoryPreviewStore();
        const candidate = fakeCandidate();
        store.showCandidatePreview(candidate, '#009E73', 'terrain:v1');
        const previous = store.activePreview;

        expect(() => store.showCandidatePreview(candidate, 'green', 'terrain:v1')).toThrow('颜色无效');
        expect(store.activePreview).toBe(previous);
    });

    it('rejects a missing source terrain key without creating a preview', () => {
        const store = useTerritoryPreviewStore();

        expect(() => store.showCandidatePreview(fakeCandidate(), '#009E73', '')).toThrow(
            '缺少来源地形键',
        );
        expect(store.activePreview).toBeNull();
    });
});
