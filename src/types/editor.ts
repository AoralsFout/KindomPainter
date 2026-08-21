// 底部工具栏的可用工具
export type ToolId = 'cursor' | 'country' | 'facility' | 'path' | 'arrow';

export interface ToolDef {
    id: ToolId;
    label: string;
    hint: string;
}

export const TOOL_LIST: readonly ToolDef[] = [
    { id: 'cursor', label: '鼠标', hint: '拖动平移地图,滚轮缩放高度' },
    { id: 'country', label: '国家画笔', hint: '涂抹出国家领土(绘制功能开发中,当前仍可平移)' },
    { id: 'facility', label: '设施标签', hint: '放置城市、要塞等设施标记(绘制功能开发中)' },
    { id: 'path', label: '路径画笔', hint: '绘制道路、边境等路径(绘制功能开发中)' },
    { id: 'arrow', label: '箭头', hint: '绘制行军方向箭头(绘制功能开发中)' },
];

// —— 各画笔的可配置属性(右侧面板编辑) ——

export interface CountryBrushOptions {
    color: string; // 国家填充色
    size: number; // 笔刷半径
    hardness: number; // 边缘硬度 0~1
}

export type FacilityShape = 'circle' | 'square' | 'triangle';

export interface FacilityBrushOptions {
    color: string;
    size: number;
    shape: FacilityShape;
}

export type PathLineStyle = 'solid' | 'dashed';

export interface PathBrushOptions {
    color: string;
    width: number;
    style: PathLineStyle;
}

export interface ArrowBrushOptions {
    color: string;
    width: number;
    headSize: number;
}

// —— 选中对象(占位:暂无拾取,先用虚拟国家信息) ——

export interface VirtualCountry {
    id: string;
    name: string;
    capital: string;
    color: string; // 国家代表色
    population: number; // 万人
    area: number; // 万 km²
    cities: number; // 主要城市数
    terrain: string; // 主要地形
    stability: number; // 稳定度 0~100
    economy: number; // 经济 0~100
    military: number; // 军力 0~100
}

export interface CountrySelection {
    kind: 'country';
    country: VirtualCountry;
}

export type Selection = CountrySelection | null;
