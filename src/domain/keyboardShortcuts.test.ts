import { describe, expect, it } from 'vitest';
import {
    blocksCommandShortcut,
    blocksUnmodifiedEditorShortcut,
    EDITOR_SHORTCUT_GROUPS,
    isTextEditingTarget,
} from './keyboardShortcuts';

describe('editor keyboard conflicts and help', () => {
    const event = (overrides: Partial<Parameters<typeof blocksUnmodifiedEditorShortcut>[0]> = {}) => ({
        altKey: false, ctrlKey: false, metaKey: false, isComposing: false, target: null, ...overrides,
    });

    it('documents every tool plus timeline, command, drawing and help actions', () => {
        const actions = EDITOR_SHORTCUT_GROUPS.flatMap((group) => group.shortcuts);
        expect(actions.filter((item) => ['Z', 'X', 'C', 'V', 'B'].includes(item.keys))).toHaveLength(5);
        expect(actions.some((item) => item.keys === '?')).toBe(true);
        expect(actions.some((item) => item.keys === 'Enter')).toBe(true);
        expect(actions.some((item) => item.keys.includes('Shift + ←'))).toBe(true);
    });

    it('recognizes form controls and nested editable content without DOM globals', () => {
        expect(isTextEditingTarget({ tagName: 'INPUT' } as never)).toBe(true);
        expect(isTextEditingTarget({ tagName: 'DIV', closest: () => ({}) } as never)).toBe(true);
        expect(isTextEditingTarget({ tagName: 'BUTTON', closest: () => null } as never)).toBe(false);
    });

    it('blocks unmodified shortcuts for modifiers, IME, and text editing', () => {
        expect(blocksUnmodifiedEditorShortcut(event())).toBe(false);
        expect(blocksUnmodifiedEditorShortcut(event({ ctrlKey: true }))).toBe(true);
        expect(blocksUnmodifiedEditorShortcut(event({ isComposing: true }))).toBe(true);
        expect(blocksUnmodifiedEditorShortcut(event({ target: { tagName: 'TEXTAREA' } as never }))).toBe(true);
    });

    it('allows command shortcuts only with Ctrl/Cmd outside text editing', () => {
        expect(blocksCommandShortcut(event({ ctrlKey: true }))).toBe(false);
        expect(blocksCommandShortcut(event())).toBe(true);
        expect(blocksCommandShortcut(event({ metaKey: true, target: { tagName: 'INPUT' } as never }))).toBe(true);
    });
});
