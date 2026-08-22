import { describe, expect, it } from 'vitest';
import { makeEmptyProjectFixture } from './testing/projectFixtures';
import { commitCountryDetails } from './countryDetails';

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

describe('country details commit', () => {
    it('normalizes details and appends an immutable rename event', () => {
        const project = projectFixture();
        const before = JSON.stringify(project);

        const commit = commitCountryDetails({
            project,
            branchId: 'branch:root',
            at: { year: 20 },
            countryId: 'country:a',
            name: '  新   甲国 ',
            notes: '  山海之间的国家。  ',
            eventId: 'event:rename',
        });

        expect(JSON.stringify(project)).toBe(before);
        expect(commit.project.countries[0]).toMatchObject({
            initialName: '甲国',
            name: '新 甲国',
            notes: '山海之间的国家。',
        });
        expect(commit.event).toMatchObject({
            id: 'event:rename',
            at: { year: 20 },
            order: 0,
            title: '甲国更名为新 甲国',
            tags: ['更名'],
            changes: [{ type: 'country-name-set', countryId: 'country:a', name: '新 甲国' }],
        });
        expect(commit.project.branches[0]!.events[0]!.title).toBe('甲国建立');
    });

    it('updates notes without adding an event when the historical name is unchanged', () => {
        const commit = commitCountryDetails({
            project: projectFixture(),
            branchId: 'branch:root',
            at: { year: 20 },
            countryId: 'country:a',
            name: '  甲国 ',
            notes: '  ',
        });

        expect(commit.event).toBeNull();
        expect(commit.project.countries[0]).toEqual({
            id: 'country:a',
            name: '甲国',
            color: '#0072B2',
        });
        expect(commit.project.branches[0]!.events).toHaveLength(1);
    });

    it('can insert a rename before a later rename without overwriting later history', () => {
        const first = commitCountryDetails({ project: projectFixture(), branchId: 'branch:root', at: { year: 30 }, countryId: 'country:a', name: '终国', eventId: 'event:late' });
        const inserted = commitCountryDetails({ project: first.project, branchId: 'branch:root', at: { year: 20 }, countryId: 'country:a', name: '中国', eventId: 'event:early' });
        expect(inserted.project.branches[0]!.events.map((event) => event.id)).toEqual([
            'event:foundation', 'event:early', 'event:late',
        ]);
        expect(inserted.project.countries[0]!.initialName).toBe('甲国');
    });

    it('rejects duplicate or empty names and missing countries without mutation', () => {
        const project = projectFixture();
        const before = JSON.stringify(project);

        const input = { project, branchId: 'branch:root', at: { year: 20 }, countryId: 'country:a' } as const;
        expect(() => commitCountryDetails({ ...input, name: '乙国' }))
            .toThrow('已存在');
        expect(() => commitCountryDetails({ ...input, name: ' ' }))
            .toThrow('请输入国家名称');
        expect(() => commitCountryDetails({ ...input, countryId: 'country:missing', name: '丙国' }))
            .toThrow('国家不存在');
        expect(JSON.stringify(project)).toBe(before);
    });
});
