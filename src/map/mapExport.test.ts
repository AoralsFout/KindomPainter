import { describe, expect, it } from 'vitest';
import { validateMapExportOptions } from './mapExport';

describe('validateMapExportOptions', () => {
    it('accepts supported dimensions and layer presets', () => {
        expect(validateMapExportOptions({ width: 1920, height: 1080, layers: 'all' })).toEqual({ width: 1920, height: 1080, layers: 'all' });
    });
    it('rejects unsafe dimensions and unknown layers', () => {
        expect(() => validateMapExportOptions({ width: 100, height: 100, layers: 'all' })).toThrow('分辨率');
        expect(() => validateMapExportOptions({ width: 1280, height: 720, layers: 'bad' as never })).toThrow('图层');
    });
});
