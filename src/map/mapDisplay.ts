export type MapContentLayerId =
    | 'terrain'
    | 'territory'
    | 'borders'
    | 'countryLabels'
    | 'facilities'
    | 'paths'
    | 'annotations';

export interface MapLayerVisibility extends Readonly<Record<MapContentLayerId, boolean>> {}

export const MAP_LAYER_OPTIONS: readonly Readonly<{
    id: MapContentLayerId;
    label: string;
    detail: string;
}>[] = Object.freeze([
    { id: 'terrain', label: '地形与海洋', detail: '底图、山地和海面' },
    { id: 'territory', label: '领土填色', detail: '国家控制区域' },
    { id: 'borders', label: '国家边界', detail: '领土轮廓线' },
    { id: 'countryLabels', label: '国家名称', detail: '贴地国家标签' },
    { id: 'facilities', label: '设施', detail: '设施图标、名称和引导线' },
    { id: 'paths', label: '路径', detail: '道路、河流和边界注记' },
    { id: 'annotations', label: '叙事标注', detail: '箭头和文字标签' },
]);

export const DEFAULT_MAP_LAYER_VISIBILITY: MapLayerVisibility = Object.freeze({
    terrain: true,
    territory: true,
    borders: true,
    countryLabels: true,
    facilities: true,
    paths: true,
    annotations: true,
});

export function copyMapLayerVisibility(
    source: MapLayerVisibility = DEFAULT_MAP_LAYER_VISIBILITY,
): Record<MapContentLayerId, boolean> {
    return { ...source };
}
