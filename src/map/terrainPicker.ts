import * as THREE from 'three';
import type { ViewportRect } from './cameraController';
import { MAP_HEIGHT, MAP_WIDTH } from './constants';

/**
 * B-07 真实地形射线拾取。
 *
 * 拾取直接命中位移后的三维地形网格，而不是 y=0 平面：坡面、山脊和海岸
 * 都能得到真实高度，为后续工具提供可靠的落点。地图之外的射线返回 null。
 */

export interface TerrainPickResult {
    /** 命中点的世界坐标（XZ 与 y=0 平面无关）。 */
    worldX: number;
    worldY: number;
    worldZ: number;
    /** 命中点的逻辑坐标，u、v 均落在 [0,1]。 */
    u: number;
    v: number;
}

// 由客户端像素坐标计算归一化设备坐标 (NDC)。y 轴翻转，与相机透视一致。
export function clientToNdc(
    clientX: number,
    clientY: number,
    rect: ViewportRect,
): { x: number; y: number } {
    const width = rect.width || 1;
    const height = rect.height || 1;
    // 避免浮点产生的 -0，保持 NDC 结果稳定。
    const normalize = (value: number): number => (value === 0 ? 0 : value);
    return {
        x: normalize(((clientX - rect.left) / width) * 2 - 1),
        y: normalize(-(((clientY - rect.top) / height) * 2 - 1)),
    };
}

// 世界坐标 → 逻辑 (u, v)。u 随世界 X 增大，v 随世界 Z 增大；地图范围各为 [0,1]。
export function worldPointToUv(point: { x: number; z: number }): { u: number; v: number } {
    return {
        u: point.x / MAP_WIDTH + 0.5,
        v: point.z / MAP_HEIGHT + 0.5,
    };
}

// (u, v) 是否落在逻辑地图范围内。浮动误差用极小容差吸收。
export function isUvInsideMap(u: number, v: number, tolerance = 1e-6): boolean {
    return (
        u >= -tolerance
        && u <= 1 + tolerance
        && v >= -tolerance
        && v <= 1 + tolerance
    );
}

/**
 * 从相机向 NDC 点发射一条射线，命中真实地形网格表面。
 *
 * - 命中点取网格位移后的表面，因此与拾取 y=0 平面不同。
 * - 射线未命中网格，或命中点落在逻辑地图之外，返回 null。
 * - 调用前需保证相机与网格的世界矩阵最新（渲染或手动 updateMatrixWorld）。
 */
export function pickTerrainPoint(
    camera: THREE.PerspectiveCamera,
    terrainMesh: THREE.Mesh<THREE.PlaneGeometry>,
    ndcX: number,
    ndcY: number,
): TerrainPickResult | null {
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
    const hit = raycaster.intersectObject(terrainMesh, false)[0];
    if (!hit) return null;

    const { x, y, z } = hit.point;
    const { u, v } = worldPointToUv({ x, z });
    if (!isUvInsideMap(u, v)) return null;

    return { worldX: x, worldY: y, worldZ: z, u, v };
}
