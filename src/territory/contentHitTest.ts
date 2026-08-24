import type { Facility, NormalizedPoint } from '@/domain/model';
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
