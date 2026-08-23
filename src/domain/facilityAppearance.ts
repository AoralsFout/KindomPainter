import type { Facility, FacilityIcon, FacilityKind } from './model';

export interface FacilityAppearance {
    readonly icon: FacilityIcon;
    readonly color: string;
    readonly size: number;
}

export interface FacilityPreset extends FacilityAppearance {
    readonly id: string;
    readonly label: string;
    readonly category: '聚落交通' | '军事防御' | '人文信仰' | '地理资源';
    readonly glyph: string;
}

const compactPresetSize = (size: number): number => Number((Math.round(size * 0.65 / 0.05) * 0.025).toFixed(2));
const preset = (category: FacilityPreset['category'], id: FacilityIcon, label: string, glyph: string, color: string, size = 1): FacilityPreset => Object.freeze({ id, category, label, glyph, icon: id, color, size: compactPresetSize(size) });

export const FACILITY_PRESETS: readonly FacilityPreset[] = Object.freeze([
    preset('聚落交通', 'capital', '首都', '★', '#e8b93f', 1.25), preset('聚落交通', 'city', '城市', '●', '#d96f4b', 1.1),
    preset('聚落交通', 'village', '村落', '◆', '#b9874f', 0.85), preset('聚落交通', 'port', '港口', '⚓', '#3d8fc4', 1.05),
    preset('聚落交通', 'camp', '营地', '▲', '#76864a', 0.9), preset('聚落交通', 'inn', '驿站', '⌂', '#c47d37', 0.9),
    preset('军事防御', 'fortress', '要塞', '♜', '#b94e48', 1.15), preset('军事防御', 'tower', '哨塔', '♟', '#8c5864', 0.9),
    preset('军事防御', 'gate', '关隘', '▣', '#745448', 1), preset('军事防御', 'battlefield', '战场', '⚔', '#a4473e', 1.15),
    preset('军事防御', 'barracks', '军营', '▤', '#74684b', 1), preset('军事防御', 'beacon', '烽火台', '♨', '#db6736', 0.95),
    preset('人文信仰', 'palace', '宫殿', '♛', '#9b5cc2', 1.15), preset('人文信仰', 'temple', '神庙', '✦', '#8663bc', 1.05),
    preset('人文信仰', 'shrine', '圣坛', '✚', '#c26391', 0.9), preset('人文信仰', 'academy', '学院', '✎', '#4f78b8', 1),
    preset('人文信仰', 'monument', '纪念碑', '♦', '#84909c', 1), preset('人文信仰', 'tomb', '陵墓', '☗', '#6d7480', 0.95),
    preset('人文信仰', 'market', '市集', '¤', '#d18b32', 1),
    preset('地理资源', 'mine', '矿山', '⚒', '#65717b', 1), preset('地理资源', 'quarry', '采石场', '⬟', '#85827b', 0.95),
    preset('地理资源', 'farm', '农庄', '♧', '#6f9b4e', 1), preset('地理资源', 'forest', '森林', '♠', '#3d8259', 1.05),
    preset('地理资源', 'mountain', '山峰', '▲', '#78818c', 1.1), preset('地理资源', 'cave', '洞穴', '◒', '#5f5a5a', 0.95),
    preset('地理资源', 'ruin', '遗迹', '⌁', '#8e7765', 1), preset('地理资源', 'bridge', '桥梁', '⌒', '#7c6047', 1),
]);

export const FACILITY_PRESET_CATEGORIES = Object.freeze([...new Set(FACILITY_PRESETS.map((item) => item.category))]);

const LEGACY_PRESET: Record<FacilityKind, FacilityIcon> = { city: 'city', capital: 'capital', ruin: 'ruin', fortress: 'fortress' };

export function facilityPreset(icon: FacilityIcon): FacilityPreset {
    return FACILITY_PRESETS.find((item) => item.icon === icon) ?? FACILITY_PRESETS[0]!;
}

export function resolveFacilityAppearance(facility: Pick<Facility, 'kind' | 'icon' | 'color' | 'size'>): FacilityAppearance {
    const icon = facility.icon ?? (facility.kind ? LEGACY_PRESET[facility.kind] : 'city');
    const fallback = facilityPreset(icon);
    return Object.freeze({ icon, color: facility.color ?? fallback.color, size: facility.size ?? fallback.size });
}
