export type MapExportLayerPreset = 'all' | 'terrain-only';

export interface MapExportOptions {
    readonly width: number;
    readonly height: number;
    readonly layers: MapExportLayerPreset;
}

export const MAP_EXPORT_RESOLUTIONS = Object.freeze([
    { label: '1280×720', width: 1280, height: 720 },
    { label: '1920×1080', width: 1920, height: 1080 },
    { label: '2560×1440', width: 2560, height: 1440 },
]);

export function validateMapExportOptions(options: MapExportOptions): MapExportOptions {
    if (!Number.isSafeInteger(options.width) || !Number.isSafeInteger(options.height)
        || options.width < 320 || options.height < 180 || options.width > 4096 || options.height > 4096) {
        throw new RangeError('PNG 分辨率必须在 320×180 到 4096×4096 范围内');
    }
    if (options.layers !== 'all' && options.layers !== 'terrain-only') throw new TypeError('未知 PNG 图层预设');
    return Object.freeze({ ...options });
}
