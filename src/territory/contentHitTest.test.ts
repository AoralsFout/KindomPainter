import { describe, expect, it } from 'vitest';
import { facilityAtPoint, pathAtPoint } from './contentHitTest';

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

describe('pathAtPoint', () => {
    const path = { id: 'p', kind: 'road' as const, points: [{ u: 0.1, v: 0.1 }, { u: 0.9, v: 0.9 }] };
    it('hits the nearest segment within tolerance', () => {
        expect(pathAtPoint([path], { u: 0.5, v: 0.51 })?.id).toBe('p');
        expect(pathAtPoint([path], { u: 0.5, v: 0.7 })).toBeNull();
    });
});
