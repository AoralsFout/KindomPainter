import { describe, expect, it } from 'vitest';
import { facilityAtPoint } from './contentHitTest';

describe('content hit testing', () => {
    it('selects the nearest facility within the map threshold', () => {
        const facilities = [
            { id: 'facility:a', kind: 'city' as const, name: '甲', position: { u: 0.5, v: 0.5 } },
            { id: 'facility:b', kind: 'fortress' as const, name: '乙', position: { u: 0.52, v: 0.5 } },
        ];
        expect(facilityAtPoint(facilities, { u: 0.519, v: 0.5 })?.id).toBe('facility:b');
        expect(facilityAtPoint(facilities, { u: 0.9, v: 0.9 })).toBeNull();
    });
});
