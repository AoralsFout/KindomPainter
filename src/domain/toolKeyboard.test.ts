import { describe, expect, it } from 'vitest';
import { toolForKeyboardKey } from './toolKeyboard';

describe('tool keyboard shortcuts', () => {
    it('maps Z/X/C/V/B case-insensitively to editor tools', () => {
        expect(toolForKeyboardKey('z')).toBe('cursor');
        expect(toolForKeyboardKey('X')).toBe('country');
        expect(toolForKeyboardKey('c')).toBe('facility');
        expect(toolForKeyboardKey('V')).toBe('path');
        expect(toolForKeyboardKey('b')).toBe('arrow');
    });

    it('ignores unrelated keys', () => {
        expect(toolForKeyboardKey('ArrowLeft')).toBeNull();
        expect(toolForKeyboardKey('q')).toBeNull();
    });
});
