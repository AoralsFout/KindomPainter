import { describe, expect, it } from 'vitest';
import {
    copyMapLayerVisibility,
    DEFAULT_MAP_LAYER_VISIBILITY,
    MAP_LAYER_OPTIONS,
} from './mapDisplay';

describe('map display options', () => {
    it('defines every independently controlled layer once and enables it by default', () => {
        expect(MAP_LAYER_OPTIONS.map((item) => item.id)).toEqual([
            'terrain', 'territory', 'borders', 'countryLabels', 'facilities', 'paths', 'annotations',
        ]);
        expect(new Set(MAP_LAYER_OPTIONS.map((item) => item.id)).size).toBe(MAP_LAYER_OPTIONS.length);
        expect(Object.values(DEFAULT_MAP_LAYER_VISIBILITY).every(Boolean)).toBe(true);
    });

    it('copies session visibility without mutating the defaults', () => {
        const copy = copyMapLayerVisibility();
        copy.paths = false;
        expect(DEFAULT_MAP_LAYER_VISIBILITY.paths).toBe(true);
    });
});
