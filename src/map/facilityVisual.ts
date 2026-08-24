export const FACILITY_ICON_WORLD_SCALE = 0.24;

export interface FacilityVisualLayout {
    readonly iconScale: number;
    readonly labelWidth: number;
    readonly labelHeight: number;
    readonly labelOffsetY: number;
}

export function facilityVisualLayout(nameLength: number, size: number): FacilityVisualLayout {
    const iconScale = FACILITY_ICON_WORLD_SCALE * size;
    return {
        iconScale,
        labelWidth: Math.min(2.4, 0.55 + nameLength * 0.115) * size,
        labelHeight: 0.28 * size,
        labelOffsetY: (FACILITY_ICON_WORLD_SCALE * 0.72 + 0.09) * size,
    };
}
