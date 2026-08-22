import { describe, expect, it } from 'vitest';
import {
    resolveTerrainPickDebugEnabled,
    terrainPickMarkerPosition,
} from './terrainPickDebug';

describe('terrain pick debug safeguards', () => {
    it('can only enable the debug layer in a development build', () => {
        expect(resolveTerrainPickDebugEnabled(false, true)).toBe(false);
        expect(resolveTerrainPickDebugEnabled(true, true)).toBe(true);
        expect(resolveTerrainPickDebugEnabled(true, false)).toBe(false);
    });

    it('places the marker just above the exact picked surface', () => {
        expect(terrainPickMarkerPosition({
            worldX: 1.2,
            worldY: 0.04,
            worldZ: -2.3,
            u: 0.62,
            v: 0.41,
        }, 0.01)).toEqual({ x: 1.2, y: 0.05, z: -2.3 });
    });
});
