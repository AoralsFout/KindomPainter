import { describe, expect, it } from 'vitest';
import { MAX_COUNTRY_NAME_LENGTH, normalizeCountryName, validateNewCountryName } from './countryName';

describe('new country name', () => {
    it('normalizes full-width forms and repeated surrounding whitespace', () => {
        expect(normalizeCountryName('  Ａｒｄａ\n  联邦  ')).toBe('Arda 联邦');
    });

    it('rejects empty and overlong names using Unicode characters', () => {
        expect(validateNewCountryName(' \n ', [])).toMatchObject({
            valid: false,
            reason: 'empty',
        });
        expect(validateNewCountryName('界'.repeat(MAX_COUNTRY_NAME_LENGTH + 1), [])).toMatchObject({
            valid: false,
            reason: 'too-long',
        });
        expect(validateNewCountryName('🌍'.repeat(MAX_COUNTRY_NAME_LENGTH), [])).toEqual({
            valid: true,
            name: '🌍'.repeat(MAX_COUNTRY_NAME_LENGTH),
        });
    });

    it('rejects names equal after case, width, and whitespace normalization', () => {
        const existing = [{ name: 'Arda 联邦' }];

        expect(validateNewCountryName('  ＡＲＤＡ   联邦 ', existing)).toEqual({
            valid: false,
            reason: 'duplicate',
            message: '国家名称“ARDA 联邦”已存在',
        });
    });

    it('returns the normalized name for a unique country', () => {
        expect(validateNewCountryName('  星海共和国 ', [{ name: '群山王国' }])).toEqual({
            valid: true,
            name: '星海共和国',
        });
    });
});
