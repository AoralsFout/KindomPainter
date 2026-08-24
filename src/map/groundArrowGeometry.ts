import type { NormalizedPoint } from '@/domain/model';
import { uvToWorldPoint, worldPointToUv } from './mapCoordinates';

export interface GroundArrowGeometryData {
    readonly positions: Float32Array;
    readonly indices: number[];
}

const SURFACE_OFFSET = 0.006;

export function createGroundArrowGeometry(
    startUv: NormalizedPoint,
    endUv: NormalizedPoint,
    sampleHeight: (u: number, v: number) => number,
): GroundArrowGeometryData | null {
    const startWorld = uvToWorldPoint(startUv);
    const endWorld = uvToWorldPoint(endUv);
    const dx = endWorld.x - startWorld.x;
    const dz = endWorld.z - startWorld.z;
    const length = Math.hypot(dx, dz);
    if (length < 1e-6) return null;

    const direction = { x: dx / length, z: dz / length };
    const perpendicular = { x: -direction.z, z: direction.x };
    const headLength = Math.min(0.42, length * 0.32);
    const shaftEnd = {
        x: endWorld.x - direction.x * headLength,
        z: endWorld.z - direction.z * headLength,
    };
    const shaftHalfWidth = Math.min(0.065, length * 0.08);
    const headHalfWidth = shaftHalfWidth * 2.35;
    const flatPoints = [
        { x: startWorld.x + perpendicular.x * shaftHalfWidth, z: startWorld.z + perpendicular.z * shaftHalfWidth },
        { x: startWorld.x - perpendicular.x * shaftHalfWidth, z: startWorld.z - perpendicular.z * shaftHalfWidth },
        { x: shaftEnd.x + perpendicular.x * shaftHalfWidth, z: shaftEnd.z + perpendicular.z * shaftHalfWidth },
        { x: shaftEnd.x - perpendicular.x * shaftHalfWidth, z: shaftEnd.z - perpendicular.z * shaftHalfWidth },
        { x: shaftEnd.x + perpendicular.x * headHalfWidth, z: shaftEnd.z + perpendicular.z * headHalfWidth },
        { x: shaftEnd.x - perpendicular.x * headHalfWidth, z: shaftEnd.z - perpendicular.z * headHalfWidth },
        { x: endWorld.x, z: endWorld.z },
    ];
    const positions = new Float32Array(flatPoints.length * 3);
    flatPoints.forEach((point, index) => {
        const uv = worldPointToUv(point);
        positions[index * 3] = point.x;
        positions[index * 3 + 1] = Math.max(0, sampleHeight(uv.u, uv.v)) + SURFACE_OFFSET;
        positions[index * 3 + 2] = point.z;
    });
    // 箭头底边在杆身宽度处细分，并复用杆身末端顶点。这样即使两侧地形高度
    // 差异很大，箭头和杆身仍沿同一条三维边连接，不会因各自平面插值而裂开。
    return {
        positions,
        indices: [
            0, 1, 2,
            2, 1, 3,
            4, 2, 6,
            2, 3, 6,
            3, 5, 6,
        ],
    };
}
