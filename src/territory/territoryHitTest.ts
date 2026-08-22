import type { EntityId, NormalizedPoint } from '@/domain/model';
import { normalizedPointToTerritoryCellIndex } from './gridCoordinates';
import type { TerritoryOwnershipGrid } from './ownershipGrid';
import { territoryOwnerIdAt } from './ownershipGrid';

export function territoryOwnerAtPoint(
    ownership: TerritoryOwnershipGrid,
    point: NormalizedPoint,
): EntityId | null {
    const cellIndex = normalizedPointToTerritoryCellIndex(point);
    return cellIndex === null ? null : territoryOwnerIdAt(ownership, cellIndex);
}
