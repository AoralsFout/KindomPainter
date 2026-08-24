import { describe, expect, it } from 'vitest';
import { annotationAtPoint, facilityAtPoint, pathAtPoint } from './contentHitTest';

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

describe('annotationAtPoint', () => {
    it('hits text anchors and arrow segments', () => {
        const annotations = [
            { id: 'text', kind: 'text' as const, text: '都城', position: { u: 0.2, v: 0.3 } },
            { id: 'arrow', kind: 'arrow' as const, points: [{ u: 0.4, v: 0.4 }, { u: 0.8, v: 0.8 }] },
        ];
        expect(annotationAtPoint(annotations, { u: 0.21, v: 0.3 })?.id).toBe('text');
        expect(annotationAtPoint(annotations, { u: 0.6, v: 0.61 })?.id).toBe('arrow');
    });
});

describe('pathAtPoint', () => {
    const path = { id: 'p', kind: 'road' as const, points: [{ u: 0.1, v: 0.1 }, { u: 0.9, v: 0.9 }] };
    it('hits the nearest segment within tolerance', () => {
        expect(pathAtPoint([path], { u: 0.5, v: 0.51 })?.id).toBe('p');
        expect(pathAtPoint([path], { u: 0.5, v: 0.7 })).toBeNull();
    });
});
