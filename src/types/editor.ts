// 底部工具栏的可用工具
import type { FacilityIcon, PathKind, TextAnnotationPlacement } from '@/domain/model';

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
    { id: 'facility', label: '设施', hint: '使用自定义图标与预设在地表放置设施' },
    { id: 'path', label: '路径', hint: '连续落点绘制道路、商路、航线或地理注记' },
    { id: 'arrow', label: '标注', hint: '创建叙事箭头或文字标签' },
];

// —— 各画笔的可配置属性(右侧面板编辑) ——

export interface FacilityBrushOptions {
    name: string;
    icon: FacilityIcon;
    color: string;
    size: number;
    notes: string;
}

export interface PathBrushOptions {
    name: string;
    kind: PathKind;
    notes: string;
}

export interface ArrowBrushOptions {
    kind: 'arrow' | 'text';
    label: string;
    notes: string;
    /** 自由数值文本；提交时再转换，避免浏览器原生 number 输入约束。 */
    textSize: string;
    textPlacement: TextAnnotationPlacement;
}
