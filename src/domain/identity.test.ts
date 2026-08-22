import { describe, expect, it } from 'vitest';
import {
    assignCountryColor,
    canArchiveCountry,
    contrastRatio,
    COUNTRY_COLOR_PALETTE,
    createUniqueEntityId,
    isReservedCountryId,
    labelColorForCountry,
    UNCLAIMED_COUNTRY_ID,
} from './identity';

describe('entity identity', () => {
    it('keeps unclaimed territory reserved and non-archivable', () => {
        expect(isReservedCountryId(UNCLAIMED_COUNTRY_ID)).toBe(true);
        expect(canArchiveCountry(UNCLAIMED_COUNTRY_ID)).toBe(false);
        expect(canArchiveCountry('country:arda')).toBe(true);
    });

    it('retries collisions and returns a namespaced unique id', () => {
        const values = ['collision', 'collision', 'unique'];
        const id = createUniqueEntityId(
            'event',
            ['event:collision'],
            () => values.shift() ?? 'unexpected',
        );

        expect(id).toBe('event:unique');
    });

    it('fails clearly when the id source never produces a unique value', () => {
        expect(() => createUniqueEntityId(
            'country',
            ['country:duplicate'],
            () => 'duplicate',
        )).toThrow('无法为 country 生成唯一 ID');
    });
});

describe('country colors', () => {
    it('uses every palette color before reusing one', () => {
        const assigned: string[] = [];
        for (let index = 0; index < COUNTRY_COLOR_PALETTE.length; index++) {
            assigned.push(assignCountryColor(assigned));
        }

        expect(new Set(assigned).size).toBe(COUNTRY_COLOR_PALETTE.length);
        expect(assignCountryColor(assigned)).toBe(COUNTRY_COLOR_PALETTE[0]);
    });

    it('treats existing color values case-insensitively', () => {
        expect(assignCountryColor(['#0072b2'])).toBe(COUNTRY_COLOR_PALETTE[1]);
    });

    it.each(COUNTRY_COLOR_PALETTE)('chooses accessible label contrast for %s', (color) => {
        const labelColor = labelColorForCountry(color);
        expect(contrastRatio(color, labelColor)).toBeGreaterThanOrEqual(4.5);
    });
});
