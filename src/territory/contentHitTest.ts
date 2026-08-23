import type { Facility, NormalizedPoint } from '@/domain/model';

export function facilityAtPoint(
    facilities: readonly Facility[],
    point: NormalizedPoint,
    maximumDistance = 0.025,
): Facility | null {
    let best: Facility | null = null;
    let bestDistance = maximumDistance ** 2;
    for (const facility of facilities) {
        const distance = (facility.position.u - point.u) ** 2 + (facility.position.v - point.v) ** 2;
        if (distance <= bestDistance) {
            bestDistance = distance;
            best = facility;
        }
    }
    return best;
}
