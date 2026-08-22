import { describe, expect, it } from 'vitest';
import { makeEmptyProjectFixture } from './testing/projectFixtures';
import { updateCountryDetails } from './countryDetails';

function projectFixture() {
    return makeEmptyProjectFixture({
        countries: [
            { id: 'country:a', name: '甲国', color: '#0072B2', notes: '旧备注' },
            { id: 'country:b', name: '乙国', color: '#D55E00' },
        ],
        branches: [{
            id: 'branch:root',
            name: '主世界线',
            events: [{
                id: 'event:foundation',
                at: { year: 12 },
                order: 0,
                title: '甲国建立',
                tags: ['建国'],
                relatedCountryIds: ['country:a'],
                changes: [],
            }],
        }],
    });
}

describe('country details update', () => {
    it('normalizes name and notes without rewriting historical event text', () => {
        const project = projectFixture();
        const before = JSON.stringify(project);

        const updated = updateCountryDetails(project, 'country:a', {
            name: '  新   甲国 ',
            notes: '  山海之间的国家。  ',
        });

        expect(JSON.stringify(project)).toBe(before);
        expect(updated.countries[0]).toMatchObject({
            name: '新 甲国',
            notes: '山海之间的国家。',
        });
        expect(updated.branches[0]!.events[0]!.title).toBe('甲国建立');
    });

    it('removes blank notes and allows keeping the current normalized name', () => {
        const updated = updateCountryDetails(projectFixture(), 'country:a', {
            name: '  甲国 ',
            notes: '  ',
        });

        expect(updated.countries[0]).toEqual({
            id: 'country:a',
            name: '甲国',
            color: '#0072B2',
        });
    });

    it('rejects duplicate or empty names and missing countries without mutation', () => {
        const project = projectFixture();
        const before = JSON.stringify(project);

        expect(() => updateCountryDetails(project, 'country:a', { name: '乙国' }))
            .toThrow('已存在');
        expect(() => updateCountryDetails(project, 'country:a', { name: ' ' }))
            .toThrow('请输入国家名称');
        expect(() => updateCountryDetails(project, 'country:missing', { name: '丙国' }))
            .toThrow('国家不存在');
        expect(JSON.stringify(project)).toBe(before);
    });
});
