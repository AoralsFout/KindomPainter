import * as THREE from 'three';
import { MAP_HEIGHT, MAP_WIDTH } from './constants';
import { clampUvToMap, worldPointToUv } from './mapCoordinates';

export {
    clampUvToMap,
    clientToNdc,
    isUvInsideMap,
    uvToWorldPoint,
    worldPointToUv,
} from './mapCoordinates';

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

export type TerrainWorldHeightSampler = (u: number, v: number) => number;

const SURFACE_SEARCH_STEPS = 48;
const SURFACE_BISECTION_STEPS = 24;
const SURFACE_EPSILON = 1e-7;
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const rayPoint = new THREE.Vector3();

function clipRayAxis(
    origin: number,
    direction: number,
    minimum: number,
    maximum: number,
    interval: { start: number; end: number },
): boolean {
    if (Math.abs(direction) < Number.EPSILON) {
        return origin >= minimum && origin <= maximum;
    }

    const first = (minimum - origin) / direction;
    const second = (maximum - origin) / direction;
    interval.start = Math.max(interval.start, Math.min(first, second));
    interval.end = Math.min(interval.end, Math.max(first, second));
    return interval.start <= interval.end;
}

function mapRayInterval(ray: THREE.Ray, maximumDistance: number): { start: number; end: number } | null {
    const interval = { start: 0, end: maximumDistance };
    if (!clipRayAxis(ray.origin.x, ray.direction.x, -MAP_WIDTH / 2, MAP_WIDTH / 2, interval)) {
        return null;
    }
    if (!clipRayAxis(ray.origin.z, ray.direction.z, -MAP_HEIGHT / 2, MAP_HEIGHT / 2, interval)) {
        return null;
    }
    return interval.end >= 0 ? interval : null;
}

function surfaceDeltaAt(
    ray: THREE.Ray,
    distance: number,
    sampleWorldHeight: TerrainWorldHeightSampler,
): number | null {
    ray.at(distance, rayPoint);
    const rawUv = worldPointToUv(rayPoint);
    const uv = clampUvToMap(rawUv.u, rawUv.v);
    return uv ? rayPoint.y - sampleWorldHeight(uv.u, uv.v) : null;
}

function resultAt(
    ray: THREE.Ray,
    distance: number,
    sampleWorldHeight: TerrainWorldHeightSampler,
): TerrainPickResult | null {
    ray.at(distance, rayPoint);
    const rawUv = worldPointToUv(rayPoint);
    const uv = clampUvToMap(rawUv.u, rawUv.v);
    if (!uv) return null;
    return {
        worldX: rayPoint.x,
        worldY: sampleWorldHeight(uv.u, uv.v),
        worldZ: rayPoint.z,
        ...uv,
    };
}

/**
 * 从相机向 NDC 点发射一条射线，命中由确定性高度函数定义的真实地形表面。
 *
 * - 拾取不依赖本机显示网格，因此切换显示精度不会改变工具落点或历史数据。
 * - 射线未命中网格，或命中点落在逻辑地图之外，返回 null。
 * - 调用前需保证相机世界矩阵最新（渲染或手动 updateMatrixWorld）。
 */
export function pickTerrainPoint(
    camera: THREE.PerspectiveCamera,
    sampleWorldHeight: TerrainWorldHeightSampler,
    ndcX: number,
    ndcY: number,
): TerrainPickResult | null {
    ndc.set(ndcX, ndcY);
    raycaster.setFromCamera(ndc, camera);
    const interval = mapRayInterval(raycaster.ray, camera.far);
    if (!interval) return null;

    let previousDistance = interval.start;
    let previousDelta = surfaceDeltaAt(raycaster.ray, previousDistance, sampleWorldHeight);
    if (previousDelta === null) return null;
    if (Math.abs(previousDelta) <= SURFACE_EPSILON) {
        return resultAt(raycaster.ray, previousDistance, sampleWorldHeight);
    }

    for (let step = 1; step <= SURFACE_SEARCH_STEPS; step++) {
        const distance = THREE.MathUtils.lerp(interval.start, interval.end, step / SURFACE_SEARCH_STEPS);
        const delta = surfaceDeltaAt(raycaster.ray, distance, sampleWorldHeight);
        if (delta === null) continue;

        if (Math.abs(delta) <= SURFACE_EPSILON || previousDelta * delta < 0) {
            let lower = previousDistance;
            let upper = distance;
            let lowerDelta = previousDelta;
            for (let iteration = 0; iteration < SURFACE_BISECTION_STEPS; iteration++) {
                const middle = (lower + upper) / 2;
                const middleDelta = surfaceDeltaAt(raycaster.ray, middle, sampleWorldHeight);
                if (middleDelta === null) return null;
                if (Math.abs(middleDelta) <= SURFACE_EPSILON) {
                    return resultAt(raycaster.ray, middle, sampleWorldHeight);
                }
                if (lowerDelta * middleDelta <= 0) {
                    upper = middle;
                } else {
                    lower = middle;
                    lowerDelta = middleDelta;
                }
            }
            return resultAt(raycaster.ray, (lower + upper) / 2, sampleWorldHeight);
        }

        previousDistance = distance;
        previousDelta = delta;
    }

    return null;
}
