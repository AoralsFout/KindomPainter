import {
    TERRITORY_GRID_CELL_COUNT,
    TERRITORY_GRID_HEIGHT,
    TERRITORY_GRID_WIDTH,
} from './gridConfig';

export const DEFAULT_TERRITORY_PREVIEW_ALPHA = 184;

export interface TerritoryPreviewPixelInput {
    readonly candidateBits: Uint8Array;
    readonly landBits: Uint8Array;
    readonly color: string;
    readonly alpha?: number;
}

export interface TerritoryPreviewPixelData {
    readonly width: typeof TERRITORY_GRID_WIDTH;
    readonly height: typeof TERRITORY_GRID_HEIGHT;
    readonly data: Uint8Array;
    readonly visibleCellCount: number;
}

export type TerritoryPreviewSurface = 'land' | 'water';

const TERRITORY_BIT_LENGTH = Math.ceil(TERRITORY_GRID_CELL_COUNT / 8);

function hasBit(bits: Uint8Array, cellIndex: number): boolean {
    return (bits[cellIndex >>> 3]! & (1 << (cellIndex & 7))) !== 0;
}

/** 将国家色规范为可直接写入纹理的 `#RRGGBB` 形式。 */
export function normalizeTerritoryPreviewColor(color: string): string {
    const normalized = color.trim().toUpperCase();
    if (!/^#[0-9A-F]{6}$/.test(normalized)) {
        throw new TypeError(`领土预览颜色无效：${color}`);
    }
    return normalized;
}

function parseColor(color: string): readonly [number, number, number] {
    const normalized = normalizeTerritoryPreviewColor(color);
    return [
        Number.parseInt(normalized.slice(1, 3), 16),
        Number.parseInt(normalized.slice(3, 5), 16),
        Number.parseInt(normalized.slice(5, 7), 16),
    ];
}

function validateBitLength(name: string, bits: Uint8Array): void {
    if (bits.length !== TERRITORY_BIT_LENGTH) {
        throw new RangeError(`${name}必须匹配固定领土格网`);
    }
}

/**
 * 把候选位图转换为透明 RGBA 数据。首行对应逻辑地图底部，与 DataTexture
 * `flipY = false` 以及地形 UV 的左下原点约定一致。
 */
export function createTerritoryPreviewPixelData(
    input: TerritoryPreviewPixelInput,
    surface: TerritoryPreviewSurface = 'land',
): TerritoryPreviewPixelData {
    validateBitLength('候选位图', input.candidateBits);
    validateBitLength('陆地位图', input.landBits);
    const alpha = input.alpha ?? DEFAULT_TERRITORY_PREVIEW_ALPHA;
    if (!Number.isSafeInteger(alpha) || alpha < 0 || alpha > 255) {
        throw new RangeError('领土预览透明度必须是 0 到 255 的整数');
    }
    const [red, green, blue] = parseColor(input.color);
    const data = new Uint8Array(TERRITORY_GRID_CELL_COUNT * 4);
    let visibleCellCount = 0;

    for (let cellIndex = 0; cellIndex < TERRITORY_GRID_CELL_COUNT; cellIndex++) {
        const isLand = hasBit(input.landBits, cellIndex);
        if (!hasBit(input.candidateBits, cellIndex)
            || (surface === 'land' ? !isLand : isLand)) continue;
        const offset = cellIndex * 4;
        data[offset] = red;
        data[offset + 1] = green;
        data[offset + 2] = blue;
        data[offset + 3] = alpha;
        visibleCellCount++;
    }

    return Object.freeze({
        width: TERRITORY_GRID_WIDTH,
        height: TERRITORY_GRID_HEIGHT,
        data,
        visibleCellCount,
    });
}
