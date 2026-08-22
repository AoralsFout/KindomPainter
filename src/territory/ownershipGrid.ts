import { UNCLAIMED_COUNTRY_ID } from '@/domain/identity';
import type { EntityId } from '@/domain/model';
import {
    TERRITORY_GRID_CELL_COUNT,
    TERRITORY_GRID_HEIGHT,
    TERRITORY_GRID_WIDTH,
} from './gridConfig';

export const UNCLAIMED_OWNER_INDEX = 0;

export interface TerritoryOwnershipGrid {
    readonly width: typeof TERRITORY_GRID_WIDTH;
    readonly height: typeof TERRITORY_GRID_HEIGHT;
    readonly cellCount: typeof TERRITORY_GRID_CELL_COUNT;
    /** 索引 0 永远对应无主之地；水域单元的所有权值由陆地掩码忽略。 */
    readonly ownerIds: readonly EntityId[];
    readonly ownerIndexByCell: Uint32Array;
}

export function validateTerritoryOwnershipGrid(grid: TerritoryOwnershipGrid): void {
    if (grid.width !== TERRITORY_GRID_WIDTH
        || grid.height !== TERRITORY_GRID_HEIGHT
        || grid.cellCount !== TERRITORY_GRID_CELL_COUNT
        || grid.ownerIndexByCell.length !== TERRITORY_GRID_CELL_COUNT) {
        throw new RangeError('所有权格网尺寸必须匹配固定领土格网');
    }
    if (grid.ownerIds.length === 0 || grid.ownerIds[0] !== UNCLAIMED_COUNTRY_ID) {
        throw new TypeError('所有权索引 0 必须保留给无主之地');
    }
    const uniqueIds = new Set<EntityId>();
    for (const ownerId of grid.ownerIds) {
        if (typeof ownerId !== 'string' || ownerId.trim().length === 0 || uniqueIds.has(ownerId)) {
            throw new TypeError('所有权国家 ID 必须非空且唯一');
        }
        uniqueIds.add(ownerId);
    }
    for (const ownerIndex of grid.ownerIndexByCell) {
        if (ownerIndex >= grid.ownerIds.length) {
            throw new RangeError(`所有权索引不存在：${ownerIndex}`);
        }
    }
}

export function createTerritoryOwnershipGrid(
    ownerIds: readonly EntityId[],
    ownerIndexByCell: Uint32Array,
): TerritoryOwnershipGrid {
    const grid = {
        width: TERRITORY_GRID_WIDTH,
        height: TERRITORY_GRID_HEIGHT,
        cellCount: TERRITORY_GRID_CELL_COUNT,
        ownerIds: Object.freeze([...ownerIds]),
        ownerIndexByCell,
    } as const;
    validateTerritoryOwnershipGrid(grid);
    return Object.freeze(grid);
}

export function createInitialTerritoryOwnershipGrid(): TerritoryOwnershipGrid {
    return createTerritoryOwnershipGrid(
        [UNCLAIMED_COUNTRY_ID],
        new Uint32Array(TERRITORY_GRID_CELL_COUNT),
    );
}

export function territoryOwnerIdAt(
    grid: TerritoryOwnershipGrid,
    cellIndex: number,
): EntityId {
    if (!Number.isSafeInteger(cellIndex) || cellIndex < 0 || cellIndex >= grid.cellCount) {
        throw new RangeError(`领土格网索引越界：${cellIndex}`);
    }
    return grid.ownerIds[grid.ownerIndexByCell[cellIndex]!]!;
}

export function isTerritoryCellUnclaimed(
    grid: TerritoryOwnershipGrid,
    cellIndex: number,
): boolean {
    territoryOwnerIdAt(grid, cellIndex);
    return grid.ownerIndexByCell[cellIndex] === UNCLAIMED_OWNER_INDEX;
}
