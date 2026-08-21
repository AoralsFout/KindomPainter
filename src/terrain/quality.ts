export type TerrainMeshQuality =
  | "verylow"
  | "low"
  | "medium"
  | "high"
  | "veryhigh";

export interface TerrainMeshResolution {
  segmentsWidth: number;
  segmentsHeight: number;
}

export const DEFAULT_TERRAIN_MESH_QUALITY: TerrainMeshQuality = "low";

export const TERRAIN_MESH_PRESETS: Readonly<
  Record<TerrainMeshQuality, TerrainMeshResolution>
> = {
  verylow: { segmentsWidth: 160, segmentsHeight: 112 },
  low: { segmentsWidth: 320, segmentsHeight: 224 },
  medium: { segmentsWidth: 640, segmentsHeight: 448 },
  high: { segmentsWidth: 960, segmentsHeight: 672 },
  veryhigh: { segmentsWidth: 1280, segmentsHeight: 896 },
};

export function terrainMeshResolution(
  quality: TerrainMeshQuality,
): TerrainMeshResolution {
  return { ...TERRAIN_MESH_PRESETS[quality] };
}
