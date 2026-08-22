import { describe, expect, it } from 'vitest';
import { MAX_RAW_TERRITORY_STROKE_POINTS, TerritoryStrokeCapture } from './territoryStrokeCapture';

describe('territory pointer stroke capture', () => {
    it('captures cloned points and ignores consecutive duplicates', () => {
        const capture = new TerritoryStrokeCapture();
        const first = { u: 0.1, v: 0.2 };
        capture.begin(first);
        capture.append(first);
        capture.append({ u: 0.2, v: 0.3 });
        const result = capture.finish({ u: 0.1, v: 0.2 });

        expect(result).toEqual({
            status: 'captured',
            points: [first, { u: 0.2, v: 0.3 }, first],
        });
        expect(capture.isCapturing).toBe(false);
        first.u = 0.9;
        if (result.status === 'captured') expect(result.points[0]).toEqual({ u: 0.1, v: 0.2 });
    });

    it('keeps a stroke invalid after any sample leaves the map', () => {
        const capture = new TerritoryStrokeCapture();
        capture.begin({ u: 0.1, v: 0.1 });
        capture.append(null);
        capture.append({ u: 0.2, v: 0.2 });

        expect(capture.finish({ u: 0.1, v: 0.1 })).toEqual({
            status: 'invalid',
            reason: 'left-map',
        });
    });

    it('caps pathological pointer streams and can be cancelled', () => {
        const capture = new TerritoryStrokeCapture();
        capture.begin({ u: 0, v: 0 });
        for (let index = 1; index <= MAX_RAW_TERRITORY_STROKE_POINTS; index++) {
            capture.append({ u: index / (MAX_RAW_TERRITORY_STROKE_POINTS + 1), v: 0.5 });
        }
        expect(capture.finish({ u: 1, v: 1 })).toEqual({
            status: 'invalid',
            reason: 'too-many-points',
        });

        capture.begin({ u: 0.1, v: 0.1 });
        capture.cancel();
        expect(capture.isCapturing).toBe(false);
        expect(capture.pointCount).toBe(0);
    });
});
