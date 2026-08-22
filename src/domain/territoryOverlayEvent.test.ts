import { describe, expect, it } from 'vitest';
import { UNCLAIMED_COUNTRY_ID } from './identity';
import { makeEmptyProjectFixture } from './testing/projectFixtures';
import { appendTerritoryOverlay, normalizeEventTags } from './territoryOverlayEvent';
import { replayTerritoryOwnership } from '@/territory/ownershipReplay';

const countries = [
    { id: 'country:a', name: '甲国', color: '#0072B2' },
    { id: 'country:b', name: '乙国', color: '#D55E00' },
];

function input(targetCountryId = 'country:a') {
    return {
        project: makeEmptyProjectFixture({ countries }),
        branchId: 'branch:root',
        at: { year: 120 },
        targetCountryId,
        sourceComponentId: `component:${targetCountryId}:4`,
        stroke: [{ u: 0.1, v: 0.1 }, { u: 0.2, v: 0.2 }],
        affectedCells: { encoding: 'rle-v1' as const, runs: [{ start: 4, length: 3 }] },
        affectedCountryIds: ['country:b'],
        eventId: 'event:overlay',
    };
}

describe('territory overlay event commit', () => {
    it('normalizes optional metadata and atomically appends a cross-country overlay', () => {
        const source = input();
        const before = JSON.stringify(source.project);
        const commit = appendTerritoryOverlay({
            ...source,
            title: '  北境推进  ',
            description: '  越过旧边界。 ',
            tags: ['战争', ' 战争 ', '', '边境'],
        });

        expect(JSON.stringify(source.project)).toBe(before);
        expect(commit.event).toMatchObject({
            title: '北境推进',
            description: '越过旧边界。',
            tags: ['战争', '边境'],
            relatedCountryIds: ['country:a', 'country:b'],
        });
        expect(replayTerritoryOwnership(countries, commit.project.branches[0]!.events, { year: 120 })
            .ownerIndexByCell.slice(4, 7)).toEqual(new Uint32Array([1, 1, 1]));
    });

    it('uses stable defaults and keeps unclaimed out of related countries', () => {
        const expansion = appendTerritoryOverlay(input());
        expect(expansion.event.title).toBe('甲国领土扩张');
        const relinquishment = appendTerritoryOverlay(input(UNCLAIMED_COUNTRY_ID));
        expect(relinquishment.event).toMatchObject({
            title: '领土无主化', relatedCountryIds: ['country:b'], tags: [],
        });
    });

    it('rejects empty cells, unknown targets and duplicate event IDs without mutation', () => {
        const source = input();
        const before = JSON.stringify(source.project);
        expect(() => appendTerritoryOverlay({
            ...source, affectedCells: { encoding: 'rle-v1', runs: [] },
        })).toThrow('必须包含覆盖单元');
        expect(() => appendTerritoryOverlay({ ...source, targetCountryId: 'country:missing' }))
            .toThrow('目标国家不存在');
        expect(JSON.stringify(source.project)).toBe(before);
    });

    it('normalizes tags deterministically', () => {
        expect(normalizeEventTags([' 甲 ', '乙', '甲', ''])).toEqual(['甲', '乙']);
    });
});
