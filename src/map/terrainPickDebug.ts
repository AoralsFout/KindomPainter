import type { TerrainPickResult } from './terrainPicker';

export const TERRAIN_PICK_MARKER_LIFT = 0.008;

export function resolveTerrainPickDebugEnabled(
    requested: boolean,
    developmentBuild: boolean,
): boolean {
    return developmentBuild && requested;
}

export function terrainPickMarkerPosition(
    pick: TerrainPickResult,
    lift = TERRAIN_PICK_MARKER_LIFT,
): { x: number; y: number; z: number } {
    return {
        x: pick.worldX,
        y: pick.worldY + lift,
        z: pick.worldZ,
    };
}
