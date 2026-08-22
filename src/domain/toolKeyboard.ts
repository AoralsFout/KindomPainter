import type { ToolId } from '@/types/editor';

const TOOL_SHORTCUTS: Readonly<Record<string, ToolId>> = Object.freeze({
    z: 'cursor',
    x: 'country',
    c: 'facility',
    v: 'path',
    b: 'arrow',
});

export function toolForKeyboardKey(key: string): ToolId | null {
    return TOOL_SHORTCUTS[key.toLowerCase()] ?? null;
}
