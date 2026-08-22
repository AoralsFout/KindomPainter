import type { EntityId } from './model';

export const UNCLAIMED_COUNTRY_ID = 'country:unclaimed' as const;

export type EntityKind =
    | 'project'
    | 'country'
    | 'branch'
    | 'event'
    | 'facility'
    | 'path'
    | 'annotation';

type UuidFactory = () => string;

const defaultUuidFactory: UuidFactory = () => globalThis.crypto.randomUUID();

export function isReservedCountryId(id: EntityId): boolean {
    return id === UNCLAIMED_COUNTRY_ID;
}

export function canArchiveCountry(id: EntityId): boolean {
    return !isReservedCountryId(id);
}

export function createUniqueEntityId(
    kind: EntityKind,
    occupiedIds: Iterable<EntityId> = [],
    uuidFactory: UuidFactory = defaultUuidFactory,
): EntityId {
    const occupied = new Set(occupiedIds);

    for (let attempt = 0; attempt < 32; attempt++) {
        const candidate = `${kind}:${uuidFactory()}`;
        if (!occupied.has(candidate) && candidate !== UNCLAIMED_COUNTRY_ID) return candidate;
    }

    throw new Error(`无法为 ${kind} 生成唯一 ID`);
}

/**
 * Okabe-Ito 色觉友好色板。颜色只用于地图身份；文字颜色单独按对比度选择。
 */
export const COUNTRY_COLOR_PALETTE = [
    '#0072B2',
    '#D55E00',
    '#009E73',
    '#CC79A7',
    '#E69F00',
    '#56B4E9',
    '#F0E442',
    '#6B6B6B',
] as const;

function normalizeColor(color: string): string {
    return color.trim().toUpperCase();
}

export function assignCountryColor(existingColors: Iterable<string>): string {
    const usage = new Map<string, number>();
    for (const color of COUNTRY_COLOR_PALETTE) usage.set(color, 0);

    for (const color of existingColors) {
        const normalized = normalizeColor(color);
        if (usage.has(normalized)) usage.set(normalized, (usage.get(normalized) ?? 0) + 1);
    }

    return COUNTRY_COLOR_PALETTE.reduce((best, color) => (
        (usage.get(color) ?? 0) < (usage.get(best) ?? 0) ? color : best
    ));
}

function srgbChannelToLinear(channel: number): number {
    const normalized = channel / 255;
    return normalized <= 0.04045
        ? normalized / 12.92
        : ((normalized + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hexColor: string): number {
    const normalized = normalizeColor(hexColor);
    const match = /^#([0-9A-F]{2})([0-9A-F]{2})([0-9A-F]{2})$/.exec(normalized);
    if (!match) throw new Error(`无效的十六进制颜色：${hexColor}`);

    const red = match[1]!;
    const green = match[2]!;
    const blue = match[3]!;
    const r = srgbChannelToLinear(Number.parseInt(red, 16));
    const g = srgbChannelToLinear(Number.parseInt(green, 16));
    const b = srgbChannelToLinear(Number.parseInt(blue, 16));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(first: string, second: string): number {
    const firstLuminance = relativeLuminance(first);
    const secondLuminance = relativeLuminance(second);
    const lighter = Math.max(firstLuminance, secondLuminance);
    const darker = Math.min(firstLuminance, secondLuminance);
    return (lighter + 0.05) / (darker + 0.05);
}

export function labelColorForCountry(countryColor: string): '#000000' | '#FFFFFF' {
    const blackContrast = contrastRatio(countryColor, '#000000');
    const whiteContrast = contrastRatio(countryColor, '#FFFFFF');
    return blackContrast >= whiteContrast ? '#000000' : '#FFFFFF';
}
