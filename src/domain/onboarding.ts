export interface OnboardingStep {
    readonly title: string;
    readonly description: string;
    readonly action: string;
}

export const ONBOARDING_STEPS: readonly OnboardingStep[] = Object.freeze([
    { title: '确认世界', description: '先在“地形”页预览种子与地貌；不满意可以放弃预览，不会覆盖作品。', action: '观察地图并决定世界底图' },
    { title: '建立国家', description: '选择国家边界工具，在无主陆地画出闭合区域并命名国家。', action: '完成一次建国' },
    { title: '推进历史', description: '移动到底部时间线的新年份，再圈选领土表达扩张或失地。', action: '至少记录一次领土变化' },
    { title: '创建分支', description: '在任意历史节点创建世界线，尝试另一种后续而不改动原线。', action: '比较两条世界线' },
    { title: '保存成果', description: '工程会自动保存到本机；还可导出项目文件备份，或按当前图层导出 PNG。', action: '导出工程或地图图片' },
]);

export function shouldAutoOpenOnboarding(input: {
    readonly countryCount: number;
    readonly eventCount: number;
    readonly persistenceStatus: 'loading' | 'idle' | 'saving' | 'saved' | 'recovered' | 'error';
    readonly dismissed: boolean;
}): boolean {
    return !input.dismissed
        && input.countryCount === 0
        && input.eventCount === 0
        && input.persistenceStatus !== 'loading';
}
