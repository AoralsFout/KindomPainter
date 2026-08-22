export type TimelineKeyboardAction =
    | { readonly type: 'year'; readonly delta: -1 | 1 }
    | { readonly type: 'event'; readonly delta: -1 | 1 };

export function isTextEditingTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    if (target.isContentEditable) return true;
    return ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

export function timelineKeyboardAction(
    key: string,
    shiftKey: boolean,
): TimelineKeyboardAction | null {
    const delta = key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : null;
    if (delta === null) return null;
    return Object.freeze({ type: shiftKey ? 'event' : 'year', delta });
}
