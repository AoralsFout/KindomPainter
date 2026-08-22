import type { ViewportRect } from './cameraController';
import { MAP_HEIGHT, MAP_WIDTH } from './constants';

export interface MapUv {
    u: number;
    v: number;
}

export interface MapWorldPoint {
    x: number;
    z: number;
}

const UV_BOUNDARY_TOLERANCE = 1e-6;

// 客户端像素坐标 → 归一化设备坐标。屏幕 y 轴向下，因此这里需要翻转。
export function clientToNdc(
    clientX: number,
    clientY: number,
    rect: ViewportRect,
): { x: number; y: number } {
    const width = rect.width || 1;
    const height = rect.height || 1;
    const normalize = (value: number): number => (value === 0 ? 0 : value);
    return {
        x: normalize(((clientX - rect.left) / width) * 2 - 1),
        y: normalize(-(((clientY - rect.top) / height) * 2 - 1)),
    };
}

// 逻辑坐标固定为左下 (0,0)、右上 (1,1)。相机从正 Z 方向观察地图，故 v 与世界 Z 反向。
export function worldPointToUv(point: MapWorldPoint): MapUv {
    return {
        u: point.x / MAP_WIDTH + 0.5,
        v: 0.5 - point.z / MAP_HEIGHT,
    };
}

export function uvToWorldPoint(uv: MapUv): MapWorldPoint {
    return {
        x: (uv.u - 0.5) * MAP_WIDTH,
        z: (0.5 - uv.v) * MAP_HEIGHT,
    };
}

export function isUvInsideMap(
    u: number,
    v: number,
    tolerance = UV_BOUNDARY_TOLERANCE,
): boolean {
    return (
        u >= -tolerance
        && u <= 1 + tolerance
        && v >= -tolerance
        && v <= 1 + tolerance
    );
}

// 接受边界浮点误差，但对外始终兑现 [0,1] 返回契约。
export function clampUvToMap(
    u: number,
    v: number,
    tolerance = UV_BOUNDARY_TOLERANCE,
): MapUv | null {
    if (!isUvInsideMap(u, v, tolerance)) return null;
    return {
        u: Math.min(1, Math.max(0, u)),
        v: Math.min(1, Math.max(0, v)),
    };
}
