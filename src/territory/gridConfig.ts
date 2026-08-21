/**
 * 领土格网是 version 1 世界数据的固定空间基准，不得跟随地形显示质量变化。
 */
export const TERRITORY_GRID_WIDTH = 1024;
export const TERRITORY_GRID_HEIGHT = 716;
export const TERRITORY_GRID_CELL_COUNT = TERRITORY_GRID_WIDTH * TERRITORY_GRID_HEIGHT;

export interface TerritoryGridResolution {
    width: typeof TERRITORY_GRID_WIDTH;
    height: typeof TERRITORY_GRID_HEIGHT;
}

export const TERRITORY_GRID_RESOLUTION: TerritoryGridResolution = Object.freeze({
    width: TERRITORY_GRID_WIDTH,
    height: TERRITORY_GRID_HEIGHT,
});
