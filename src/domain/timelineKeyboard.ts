export type TimelineKeyboardAction =
    | { readonly type: 'year'; readonly delta: -1 | 1 }
    | { readonly type: 'event'; readonly delta: -1 | 1 };

export { isTextEditingTarget } from './keyboardShortcuts';

export function timelineKeyboardAction(
    key: string,
    shiftKey: boolean,
): TimelineKeyboardAction | null {
    const delta = key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : null;
    if (delta === null) return null;
    return Object.freeze({ type: shiftKey ? 'event' : 'year', delta });
}
