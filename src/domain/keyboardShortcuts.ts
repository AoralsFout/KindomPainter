export interface ShortcutDefinition {
    readonly keys: string;
    readonly action: string;
}

export interface ShortcutGroup {
    readonly label: string;
    readonly shortcuts: readonly ShortcutDefinition[];
}

export const EDITOR_SHORTCUT_GROUPS: readonly ShortcutGroup[] = Object.freeze([
    {
        label: '工具', shortcuts: [
            { keys: 'Z', action: '浏览地图' },
            { keys: 'X', action: '国家边界' },
            { keys: 'C', action: '放置设施' },
            { keys: 'V', action: '绘制路径' },
            { keys: 'B', action: '创建标注' },
        ],
    },
    {
        label: '时间线', shortcuts: [
            { keys: '← / →', action: '前后移动一年' },
            { keys: 'Shift + ← / →', action: '前后跳转事件' },
        ],
    },
    {
        label: '编辑', shortcuts: [
            { keys: 'Ctrl/Cmd + Z', action: '撤销' },
            { keys: 'Ctrl/Cmd + Y', action: '重做' },
            { keys: 'Ctrl/Cmd + Shift + Z', action: '重做' },
            { keys: 'Enter', action: '完成当前路径' },
            { keys: 'Esc', action: '取消当前路径或箭头' },
        ],
    },
    {
        label: '地图', shortcuts: [
            { keys: '左键拖动', action: '浏览时平移' },
            { keys: '右键拖动', action: '编辑时平移' },
            { keys: '中键拖动', action: '水平旋转' },
            { keys: '滚轮', action: '缩放' },
            { keys: '?', action: '打开或关闭本帮助' },
        ],
    },
]);

interface KeyboardConflictInput {
    readonly altKey: boolean;
    readonly ctrlKey: boolean;
    readonly metaKey: boolean;
    readonly isComposing?: boolean;
    readonly target: EventTarget | null;
}

export function isTextEditingTarget(target: EventTarget | null): boolean {
    if (!target || typeof target !== 'object') return false;
    const element = target as EventTarget & {
        readonly tagName?: string;
        readonly isContentEditable?: boolean;
        closest?(selector: string): unknown;
    };
    if (element.isContentEditable) return true;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName ?? '')) return true;
    return Boolean(element.closest?.('[contenteditable="true"]'));
}

export function blocksUnmodifiedEditorShortcut(event: KeyboardConflictInput): boolean {
    return Boolean(event.isComposing)
        || event.altKey
        || event.ctrlKey
        || event.metaKey
        || isTextEditingTarget(event.target);
}

export function blocksCommandShortcut(event: KeyboardConflictInput): boolean {
    return Boolean(event.isComposing)
        || event.altKey
        || (!event.ctrlKey && !event.metaKey)
        || isTextEditingTarget(event.target);
}
