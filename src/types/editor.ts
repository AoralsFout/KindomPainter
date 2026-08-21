// 底部工具栏的可用工具
export type ToolId = 'cursor' | 'country' | 'facility' | 'path' | 'arrow';
export type RightPanelTab = 'inspector' | 'terrain' | 'display';

export interface ToolDef {
    id: ToolId;
    label: string;
    hint: string;
}

export const TOOL_LIST: readonly ToolDef[] = [
    { id: 'cursor', label: '浏览', hint: '拖动平移地图，滚轮缩放高度' },
    { id: 'country', label: '国家边界', hint: '选择国家后，从同一连通领土起笔并回到该区域' },
    { id: 'facility', label: '设施', hint: '在地表放置城市、首都、遗迹或要塞' },
    { id: 'path', label: '路径', hint: '连续落点绘制道路、商路、航线或地理注记' },
    { id: 'arrow', label: '标注', hint: '创建叙事箭头或文字标签' },
];

// —— 各画笔的可配置属性(右侧面板编辑) ——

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
