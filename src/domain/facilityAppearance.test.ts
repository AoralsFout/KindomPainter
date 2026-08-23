import { describe, expect, it } from 'vitest';
import { FACILITY_PRESETS, FACILITY_PRESET_CATEGORIES, facilityPreset, resolveFacilityAppearance } from './facilityAppearance';

describe('facility appearance presets', () => {
    it('provides a large, categorized, uniquely keyed preset library', () => {
        expect(FACILITY_PRESETS.length).toBeGreaterThanOrEqual(24);
        expect(FACILITY_PRESET_CATEGORIES).toEqual(['聚落交通', '军事防御', '人文信仰', '地理资源']);
        expect(new Set(FACILITY_PRESETS.map((item) => item.icon)).size).toBe(FACILITY_PRESETS.length);
        expect(Math.max(...FACILITY_PRESETS.map((item) => item.size))).toBeLessThanOrEqual(0.4);
        expect(facilityPreset('city').size).toBe(0.35);
    });

    it('keeps legacy facilities readable and lets custom appearance win', () => {
        expect(resolveFacilityAppearance({ kind: 'fortress' }).icon).toBe('fortress');
        expect(resolveFacilityAppearance({ icon: 'temple', color: '#123456', size: 1.8 })).toEqual({
            icon: 'temple', color: '#123456', size: 1.8,
        });
        expect(facilityPreset('temple').label).toBe('神庙');
    });
});
