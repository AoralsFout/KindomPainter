import { describe, expect, it } from 'vitest';
import { makeEmptyProjectFixture } from './testing/projectFixtures';
import { setCountryArchived } from './countryArchive';
import { replayTerritoryOwnership } from '@/territory/ownershipReplay';

function projectFixture() {
    return makeEmptyProjectFixture({
        countries: [{ id: 'country:a', name: '甲国', color: '#0072B2' }],
        branches: [{
            id: 'branch:root',
            name: '主世界线',
            events: [{
                id: 'event:foundation',
                at: { year: 10 },
                order: 0,
                title: '甲国建立',
                tags: ['建国'],
                relatedCountryIds: ['country:a'],
                changes: [{
                    type: 'territory-overlay',
                    targetCountryId: 'country:a',
                    sourceComponentId: 'component:test',
                    stroke: [{ u: 0.1, v: 0.1 }],
                    affectedCells: { encoding: 'rle-v1', runs: [{ start: 10, length: 2 }] },
                }],
            }],
        }],
    });
}

describe('country archive semantics', () => {
    it('archives without mutating the source or changing events and ownership', () => {
        const project = projectFixture();
        const before = JSON.stringify(project);
        const ownershipBefore = replayTerritoryOwnership(
            project.countries,
            project.branches[0]!.events,
            { year: 10 },
        );

        const archived = setCountryArchived(project, 'country:a', true);
        const ownershipAfter = replayTerritoryOwnership(
            archived.countries,
            archived.branches[0]!.events,
            { year: 10 },
        );

        expect(JSON.stringify(project)).toBe(before);
        expect(archived.countries[0]?.archived).toBe(true);
        expect(archived.branches).toEqual(project.branches);
        expect(ownershipAfter.ownerIds).toEqual(ownershipBefore.ownerIds);
        expect(ownershipAfter.ownerIndexByCell).toEqual(ownershipBefore.ownerIndexByCell);
    });

    it('restores by removing the marker and treats repeated requests as no-ops', () => {
        const project = projectFixture();
        const archived = setCountryArchived(project, 'country:a', true);

        expect(setCountryArchived(archived, 'country:a', true)).toBe(archived);
        const restored = setCountryArchived(archived, 'country:a', false);
        expect(restored.countries[0]).toEqual(project.countries[0]);
        expect(restored.countries[0]).not.toHaveProperty('archived');
        expect(setCountryArchived(restored, 'country:a', false)).toBe(restored);
    });

    it('rejects a missing country without changing the project', () => {
        const project = projectFixture();
        const before = JSON.stringify(project);

        expect(() => setCountryArchived(project, 'country:missing', true))
            .toThrow('国家不存在');
        expect(() => setCountryArchived(project, 'country:unclaimed', true))
            .toThrow('无主之地不能归档');
        expect(JSON.stringify(project)).toBe(before);
    });
});
