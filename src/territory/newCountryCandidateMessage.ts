import type { NewCountryCandidateInvalidReason } from './newCountryCandidate';

const INVALID_REASON_MESSAGES: Record<NewCountryCandidateInvalidReason, string> = {
    'not-enough-points': '轨迹太短，请画出一个完整闭环',
    'start-outside-map': '请从地图地形内开始画线',
    'end-outside-map': '请在地图地形内结束画线',
    'stroke-outside-map': '轨迹必须始终位于地图地形内',
    'start-not-unclaimed': '起点必须位于无主之地',
    'end-not-unclaimed': '终点必须位于无主之地',
    'different-unclaimed-components': '首尾必须位于同一片无主之地',
    'endpoints-too-far': '首尾距离过远，请回到起点附近闭合',
    'degenerate-stroke': '轨迹没有形成有效区域，请画出更大的闭环',
    'stroke-crosses-claimed-territory': '轨迹不能穿过已有国家的陆地或水域',
    'stroke-leaves-source-component': '整条轨迹必须位于同一片无主之地',
    'no-enclosed-territory': '闭环内没有形成可创建国家的区域',
    'no-land-in-enclosure': '国家领土可以包含水域，但建国区域至少需要一格陆地',
    'encloses-non-source-territory': '闭环不能包含已有国家或其他无主连通区',
};

export function newCountryCandidateInvalidMessage(
    reason: NewCountryCandidateInvalidReason,
): string {
    return INVALID_REASON_MESSAGES[reason];
}
