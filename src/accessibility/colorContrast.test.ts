import { describe, expect, it } from 'vitest';
import { contrastRatio, relativeLuminance } from './colorContrast';

describe('accessible UI contrast', () => {
    it('calculates WCAG luminance and contrast', () => {
        expect(relativeLuminance('#000000')).toBe(0);
        expect(relativeLuminance('#ffffff')).toBe(1);
        expect(contrastRatio('#000000', '#ffffff')).toBe(21);
        expect(() => relativeLuminance('#fff')).toThrow('六位');
    });

    it.each([
        ['primary button', '#ffffff', '#3f6fd8'],
        ['primary text', '#1f2937', '#ffffff'],
        ['secondary text', '#6b7280', '#ffffff'],
        ['focus indicator', '#1d4ed8', '#ffffff'],
        ['error text', '#9f2d2d', '#fde8e8'],
    ])('%s meets normal-text AA contrast', (_name, foreground, background) => {
        expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(4.5);
    });
});
