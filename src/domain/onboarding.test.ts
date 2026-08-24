import { describe, expect, it } from 'vitest';
import { ONBOARDING_STEPS, shouldAutoOpenOnboarding } from './onboarding';

describe('first-run onboarding', () => {
    it('covers the complete MVP creation path in five steps', () => {
        expect(ONBOARDING_STEPS).toHaveLength(5);
        expect(ONBOARDING_STEPS.map((step) => step.title)).toEqual([
            '确认世界', '建立国家', '推进历史', '创建分支', '保存成果',
        ]);
    });

    it('opens only for an empty, restored-or-ready project that was not dismissed', () => {
        expect(shouldAutoOpenOnboarding({ countryCount: 0, eventCount: 0, persistenceStatus: 'idle', dismissed: false })).toBe(true);
        expect(shouldAutoOpenOnboarding({ countryCount: 0, eventCount: 0, persistenceStatus: 'loading', dismissed: false })).toBe(false);
        expect(shouldAutoOpenOnboarding({ countryCount: 1, eventCount: 0, persistenceStatus: 'idle', dismissed: false })).toBe(false);
        expect(shouldAutoOpenOnboarding({ countryCount: 0, eventCount: 0, persistenceStatus: 'idle', dismissed: true })).toBe(false);
    });
});
