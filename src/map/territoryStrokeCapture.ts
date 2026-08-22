import type { NormalizedPoint } from '@/domain/model';

export const MAX_RAW_TERRITORY_STROKE_POINTS = 10_000;

export type TerritoryStrokeCaptureResult =
    | { readonly status: 'captured'; readonly points: readonly NormalizedPoint[] }
    | { readonly status: 'invalid'; readonly reason: 'left-map' | 'too-many-points' };

function clonePoint(point: NormalizedPoint): NormalizedPoint {
    return { u: point.u, v: point.v };
}

/** 管理一次指针轨迹；任一采样点离开地形后，本次松手结果固定无效。 */
export class TerritoryStrokeCapture {
    private points: NormalizedPoint[] = [];
    private invalidReason: 'left-map' | 'too-many-points' | null = null;
    private capturing = false;

    get isCapturing(): boolean {
        return this.capturing;
    }

    get pointCount(): number {
        return this.points.length;
    }

    get currentPoints(): readonly NormalizedPoint[] {
        return this.points;
    }

    begin(point: NormalizedPoint): void {
        this.points = [clonePoint(point)];
        this.invalidReason = null;
        this.capturing = true;
    }

    append(point: NormalizedPoint | null): void {
        if (!this.capturing) return;
        if (!point) {
            this.invalidReason ??= 'left-map';
            return;
        }
        const last = this.points.at(-1);
        if (last?.u === point.u && last.v === point.v) return;
        if (this.points.length >= MAX_RAW_TERRITORY_STROKE_POINTS) {
            this.invalidReason ??= 'too-many-points';
            return;
        }
        this.points.push(clonePoint(point));
    }

    finish(point: NormalizedPoint | null): TerritoryStrokeCaptureResult {
        if (!this.capturing) throw new Error('当前没有正在采集的领土轨迹');
        this.append(point);
        const reason = this.invalidReason;
        const points = Object.freeze(this.points.map(clonePoint));
        this.reset();
        return reason
            ? Object.freeze({ status: 'invalid', reason })
            : Object.freeze({ status: 'captured', points });
    }

    cancel(): void {
        this.reset();
    }

    private reset(): void {
        this.points = [];
        this.invalidReason = null;
        this.capturing = false;
    }
}
