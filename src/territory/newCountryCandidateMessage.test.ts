import { describe, expect, it } from 'vitest';
import type { NewCountryCandidateInvalidReason } from './newCountryCandidate';
import { newCountryCandidateInvalidMessage } from './newCountryCandidateMessage';

describe('new country candidate feedback', () => {
    it.each([
        ['endpoints-too-far', '首尾距离过远'],
        ['stroke-crosses-claimed-territory', '不能穿过已有国家'],
        ['no-enclosed-territory', '没有形成可创建国家的区域'],
        ['no-land-in-enclosure', '至少需要一格陆地'],
    ] satisfies [NewCountryCandidateInvalidReason, string][])('%s is actionable', (reason, text) => {
        expect(newCountryCandidateInvalidMessage(reason)).toContain(text);
    });
});
