import type { Facility, NormalizedPoint, WorldAnnotation, WorldPath } from '@/domain/model';
import { resolveFacilityAppearance } from '@/domain/facilityAppearance';
import { MAP_HEIGHT, MAP_WIDTH } from '@/map/constants';
import { facilityVisualLayout } from '@/map/facilityVisual';

export function facilityAtPoint(
    facilities: readonly Facility[],
    point: NormalizedPoint,
): Facility | null {
    let best: Facility | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const facility of facilities) {
        const dx = (facility.position.u - point.u) * MAP_WIDTH;
        const dz = (facility.position.v - point.v) * MAP_HEIGHT;
        const distance = dx ** 2 + dz ** 2;
        const iconRadius = facilityVisualLayout(
            facility.name.length,
            resolveFacilityAppearance(facility).size,
        ).iconScale / 2;
        if (distance <= iconRadius ** 2 && distance <= bestDistance) {
            bestDistance = distance;
            best = facility;
        }
    }
    return best;
}

function distanceToSegment(point: NormalizedPoint, start: NormalizedPoint, end: NormalizedPoint): number {
    const dx = end.u - start.u;
    const dy = end.v - start.v;
    const lengthSquared = dx * dx + dy * dy;
    if (lengthSquared === 0) return Math.hypot(point.u - start.u, point.v - start.v);
    const t = Math.max(0, Math.min(1, ((point.u - start.u) * dx + (point.v - start.v) * dy) / lengthSquared));
    return Math.hypot(point.u - (start.u + t * dx), point.v - (start.v + t * dy));
}

export function pathAtPoint(
    paths: readonly WorldPath[],
    point: NormalizedPoint,
    maximumDistance = 0.018,
): WorldPath | null {
    let best: WorldPath | null = null;
    let bestDistance = maximumDistance;
    for (const path of paths) {
        for (let index = 1; index < path.points.length; index++) {
            const distance = distanceToSegment(point, path.points[index - 1]!, path.points[index]!);
            if (distance <= bestDistance) {
                bestDistance = distance;
                best = path;
            }
        }
    }
    return best;
}

export function annotationAtPoint(
    annotations: readonly WorldAnnotation[],
    point: NormalizedPoint,
    maximumDistance = 0.025,
): WorldAnnotation | null {
    let best: WorldAnnotation | null = null;
    let bestDistance = maximumDistance;
    for (const annotation of annotations) {
        const distance = annotation.kind === 'text'
            ? Math.hypot(point.u - annotation.position.u, point.v - annotation.position.v)
            : Math.min(...annotation.points.slice(1).map((end, index) => distanceToSegment(point, annotation.points[index]!, end)));
        if (distance <= bestDistance) { bestDistance = distance; best = annotation; }
    }
    return best;
}
