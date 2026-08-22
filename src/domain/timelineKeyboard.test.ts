import { describe, expect, it } from 'vitest';
import { timelineKeyboardAction } from './timelineKeyboard';

describe('timeline keyboard commands', () => {
    it('maps arrows to years and shifted arrows to events', () => {
        expect(timelineKeyboardAction('ArrowLeft', false)).toEqual({ type: 'year', delta: -1 });
        expect(timelineKeyboardAction('ArrowRight', false)).toEqual({ type: 'year', delta: 1 });
        expect(timelineKeyboardAction('ArrowLeft', true)).toEqual({ type: 'event', delta: -1 });
        expect(timelineKeyboardAction('ArrowRight', true)).toEqual({ type: 'event', delta: 1 });
        expect(timelineKeyboardAction('z', false)).toBeNull();
    });
});
