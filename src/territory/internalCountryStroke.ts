import type { NormalizedPoint } from '@/domain/model';
import {
    TERRITORY_GRID_HEIGHT,
    TERRITORY_GRID_WIDTH,
} from './gridConfig';
import {
    rasterizeTerritoryStroke,
    sampleTerritoryStroke,
    simplifyTerritoryStroke,
    type TerritoryStrokeBarrier,
    type TerritoryStrokeOptions,
} from './stroke';

export const DEFAULT_INTERNAL_COUNTRY_CLOSURE_DISTANCE_CELLS = 12;

export interface InternalCountryStrokeOptions extends TerritoryStrokeOptions {
    readonly maximumClosureDistanceCells?: number;
}

export type InternalCountryStrokePreparation =
    | {
        readonly status: 'valid';
        readonly sampledPoints: readonly NormalizedPoint[];
        /** 保存用户轨迹时不重复首点；闭合边仅是确定性派生数据。 */
        readonly simplifiedPoints: readonly NormalizedPoint[];
        readonly closureDistanceCells: number;
        readonly closedBarrier: TerritoryStrokeBarrier;
    }
    | {
        readonly status: 'invalid';
        readonly reason: 'not-enough-points' | 'endpoints-too-far' | 'degenerate-stroke';
        readonly closureDistanceCells?: number;
    };

function endpointGridDistance(points: readonly NormalizedPoint[]): number {
    const first = points[0]!;
    const last = points.at(-1)!;
    return Math.hypot(
        (last.u - first.u) * TERRITORY_GRID_WIDTH,
        (last.v - first.v) * TERRITORY_GRID_HEIGHT,
    );
}

/** 将闭合或近闭合的无主地圈选轨迹补成确定性的四连通格网屏障。 */
export function prepareInternalCountryStroke(
    points: readonly NormalizedPoint[],
    options: InternalCountryStrokeOptions = {},
): InternalCountryStrokePreparation {
    if (points.length < 3) return Object.freeze({ status: 'invalid', reason: 'not-enough-points' });
    const maximumClosureDistance = options.maximumClosureDistanceCells
        ?? DEFAULT_INTERNAL_COUNTRY_CLOSURE_DISTANCE_CELLS;
    if (!Number.isFinite(maximumClosureDistance) || maximumClosureDistance < 0) {
        throw new RangeError('最大闭合距离必须是非负有限数');
    }

    // 先借采样函数兑现坐标校验，再计算用户实际首尾距离。
    const validated = sampleTerritoryStroke(points, Number.MAX_VALUE);
    const closureDistanceCells = endpointGridDistance(validated);
    if (closureDistanceCells > maximumClosureDistance) {
        return Object.freeze({
            status: 'invalid',
            reason: 'endpoints-too-far',
            closureDistanceCells,
        });
    }

    const openPoints = [...points];
    const first = openPoints[0]!;
    const last = openPoints.at(-1)!;
    if (first.u === last.u && first.v === last.v) openPoints.pop();
    if (openPoints.length < 3) {
        return Object.freeze({ status: 'invalid', reason: 'degenerate-stroke' });
    }
    const sampledPoints = sampleTerritoryStroke(
        openPoints,
        options.maximumSampleSpacingCells,
    );
    const simplifiedPoints = simplifyTerritoryStroke(
        sampledPoints,
        options.simplifyToleranceCells,
    );
    if (simplifiedPoints.length < 3) {
        return Object.freeze({ status: 'invalid', reason: 'degenerate-stroke' });
    }
    const closedPoints = [...simplifiedPoints, simplifiedPoints[0]!];

    return Object.freeze({
        status: 'valid',
        sampledPoints: Object.freeze(sampledPoints),
        simplifiedPoints: Object.freeze(simplifiedPoints),
        closureDistanceCells,
        closedBarrier: rasterizeTerritoryStroke(closedPoints),
    });
}
