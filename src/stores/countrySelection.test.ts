import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { makeEmptyProjectFixture } from '@/domain/testing/projectFixtures';
import { useCountrySelectionStore } from './countrySelection';
import { useProjectStore } from './project';

describe('country selection store', () => {
    beforeEach(() => setActivePinia(createPinia()));

    it('selects only countries from the current project without serializing selection', () => {
        const projectStore = useProjectStore();
        projectStore.replaceProject(makeEmptyProjectFixture({
            countries: [{ id: 'country:a', name: '甲国', color: '#0072B2' }],
        }));
        const selection = useCountrySelectionStore();

        selection.selectCountry('country:a');

        expect(selection.selectedCountry?.name).toBe('甲国');
        expect(JSON.parse(JSON.stringify(projectStore.project))).not.toHaveProperty('selectedCountryId');
        expect(() => selection.selectCountry('country:missing')).toThrow('国家不存在');
        expect(selection.selectedCountryId).toBe('country:a');
    });

    it('keeps selection through metadata edits and clears it when the country disappears', () => {
        const projectStore = useProjectStore();
        projectStore.replaceProject(makeEmptyProjectFixture({
            countries: [{ id: 'country:a', name: '甲国', color: '#0072B2' }],
        }));
        const selection = useCountrySelectionStore();
        selection.selectCountry('country:a');

        projectStore.replaceCountryDetails('country:a', { name: '新甲国', notes: '备注' });
        expect(selection.selectedCountry).toMatchObject({ name: '新甲国', notes: '备注' });
        expect(selection.selectedCountryId).toBe('country:a');

        projectStore.setCountryArchiveStatus('country:a', true);
        expect(selection.selectedCountry?.archived).toBe(true);
        expect(selection.selectedCountryId).toBe('country:a');

        projectStore.replaceProject(makeEmptyProjectFixture({ id: 'project:replacement' }));
        expect(selection.selectedCountryId).toBeNull();
        expect(selection.selectedCountry).toBeNull();
    });
});
