export type TerrainMeshQuality = 'draft' | 'standard' | 'high';

export interface TerrainMeshResolution {
    segmentsWidth: number;
    segmentsHeight: number;
}

export const DEFAULT_TERRAIN_MESH_QUALITY: TerrainMeshQuality = 'standard';

export const TERRAIN_MESH_PRESETS: Readonly<Record<TerrainMeshQuality, TerrainMeshResolution>> = {
    draft: { segmentsWidth: 160, segmentsHeight: 112 },
    standard: { segmentsWidth: 320, segmentsHeight: 224 },
    high: { segmentsWidth: 640, segmentsHeight: 448 },
};

export function terrainMeshResolution(
    quality: TerrainMeshQuality,
): TerrainMeshResolution {
    return { ...TERRAIN_MESH_PRESETS[quality] };
}
