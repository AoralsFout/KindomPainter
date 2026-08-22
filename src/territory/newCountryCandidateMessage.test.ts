import { describe, expect, it } from 'vitest';
import type { NewCountryCandidateInvalidReason } from './newCountryCandidate';
import { newCountryCandidateInvalidMessage } from './newCountryCandidateMessage';

describe('new country candidate feedback', () => {
    it.each([
        ['endpoints-too-far', '首尾距离过远'],
        ['stroke-crosses-water', '不能穿过海洋或湖泊'],
        ['stroke-crosses-claimed-land', '不能穿过已有国家'],
        ['no-enclosed-land', '没有可创建国家的无主陆地'],
    ] satisfies [NewCountryCandidateInvalidReason, string][])('%s is actionable', (reason, text) => {
        expect(newCountryCandidateInvalidMessage(reason)).toContain(text);
    });
});
