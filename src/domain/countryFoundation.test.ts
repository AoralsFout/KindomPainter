import { describe, expect, it } from 'vitest';
import { makeEmptyProjectFixture } from './testing/projectFixtures';
import { appendCountryFoundation } from './countryFoundation';
import { replayTerritoryOwnership } from '@/territory/ownershipReplay';

const COUNTRY = { id: 'country:new', name: '群岛联邦', color: '#0072B2' } as const;

function foundationInput() {
    return {
        project: makeEmptyProjectFixture(),
        branchId: 'branch:root',
        at: { year: 240 },
        country: COUNTRY,
        sourceComponentId: 'component:country:unclaimed:0',
        stroke: [
            { u: 0.1, v: 0.1 },
            { u: 0.2, v: 0.1 },
            { u: 0.2, v: 0.2 },
        ],
        affectedCells: { encoding: 'rle-v1' as const, runs: [{ start: 10, length: 3 }] },
        eventId: 'event:foundation',
    };
}

describe('country foundation project commit', () => {
    it('atomically appends a stable foundation event and replays its territory', () => {
        const input = foundationInput();
        input.project.branches[0]!.events.push({
            id: 'event:earlier',
            at: { year: 240 },
            order: 4,
            title: '同年旧事件',
            tags: [],
            relatedCountryIds: [],
            changes: [],
        });
        const before = JSON.stringify(input.project);

        const commit = appendCountryFoundation(input);

        expect(JSON.stringify(input.project)).toBe(before);
        expect(commit.project).not.toBe(input.project);
        expect(commit.project.countries).toContainEqual(COUNTRY);
        expect(commit.event).toMatchObject({
            id: 'event:foundation',
            at: { year: 240 },
            order: 5,
            title: '群岛联邦建立',
            tags: ['建国'],
            relatedCountryIds: [COUNTRY.id],
        });
        expect(commit.event.changes).toEqual([{
            type: 'territory-overlay',
            targetCountryId: COUNTRY.id,
            sourceComponentId: input.sourceComponentId,
            stroke: input.stroke,
            affectedCells: input.affectedCells,
        }]);

        const beforeFoundation = replayTerritoryOwnership(
            commit.project.countries,
            commit.project.branches[0]!.events,
            { year: 239 },
        );
        const afterFoundation = replayTerritoryOwnership(
            commit.project.countries,
            commit.project.branches[0]!.events,
            { year: 240 },
        );
        expect(beforeFoundation.ownerIndexByCell[10]).toBe(0);
        expect([...afterFoundation.ownerIndexByCell.slice(10, 13)]).toEqual([1, 1, 1]);
    });

    it('rejects missing branches, empty territory and duplicate IDs without mutation', () => {
        const input = foundationInput();
        const before = JSON.stringify(input.project);

        expect(() => appendCountryFoundation({ ...input, branchId: 'branch:missing' }))
            .toThrow('建国分支不存在');
        expect(() => appendCountryFoundation({
            ...input,
            affectedCells: { encoding: 'rle-v1', runs: [] },
        })).toThrow('必须包含领土单元');
        expect(JSON.stringify(input.project)).toBe(before);
        input.project.branches[0]!.events.push({
            id: input.eventId,
            at: { year: 0 },
            order: 0,
            title: '占用 ID',
            tags: [],
            relatedCountryIds: [],
            changes: [],
        });
        const occupiedBefore = JSON.stringify(input.project);
        expect(() => appendCountryFoundation(input)).toThrow('事件 ID 已存在');
        expect(JSON.stringify(input.project)).toBe(occupiedBefore);
        expect(input.project.countries).toEqual([]);
    });

    it('validates the complete next project before returning it', () => {
        const input = foundationInput();
        const before = JSON.stringify(input.project);

        expect(() => appendCountryFoundation({
            ...input,
            country: { ...COUNTRY, color: 'blue' },
        })).toThrow('无法提交无效的建国事件');
        expect(JSON.stringify(input.project)).toBe(before);
    });
});
