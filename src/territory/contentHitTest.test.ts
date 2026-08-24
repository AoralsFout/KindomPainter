import { describe, expect, it } from 'vitest';
import { facilityAtPoint } from './contentHitTest';

describe('content hit testing', () => {
    it('selects the nearest facility within the map threshold', () => {
        const facilities = [
            { id: 'facility:a', icon: 'city' as const, color: '#d96f4b', size: 0.1, name: '甲', position: { u: 0.5, v: 0.5 } },
            { id: 'facility:b', icon: 'fortress' as const, color: '#b94e48', size: 0.1, name: '乙', position: { u: 0.52, v: 0.5 } },
        ];
        expect(facilityAtPoint(facilities, { u: 0.519, v: 0.5 })?.id).toBe('facility:b');
        expect(facilityAtPoint(facilities, { u: 0.518, v: 0.5 })).toBeNull();
        expect(facilityAtPoint(facilities, { u: 0.9, v: 0.9 })).toBeNull();
    });

    it('scales the clickable radius with the rendered icon instead of a fixed map threshold', () => {
        const small = { id: 'facility:small', icon: 'city' as const, color: '#d96f4b', size: 0.1, name: '小', position: { u: 0.5, v: 0.5 } };
        const large = { ...small, id: 'facility:large', size: 1 };
        expect(facilityAtPoint([small], { u: 0.502, v: 0.5 })).toBeNull();
        expect(facilityAtPoint([large], { u: 0.51, v: 0.5 })?.id).toBe('facility:large');
    });
});
