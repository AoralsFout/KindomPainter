import { createUniqueEntityId, type EntityKind } from './identity';
import { PROJECT_VERSION, type EntityId, type WorldProject } from './model';
import {
    cloneTerrainConfig,
    createDefaultTerrainConfig,
    type TerrainConfig,
} from './terrain';

export interface CreateWorldProjectInput {
    name?: string;
    id?: EntityId;
    rootBranchId?: EntityId;
    rootBranchName?: string;
    terrainSeed?: string;
    terrain?: TerrainConfig;
}

export type EntityIdFactory = (
    kind: EntityKind,
    occupiedIds?: Iterable<EntityId>,
) => EntityId;

export function createEmptyWorldProject(
    input: CreateWorldProjectInput = {},
    createId: EntityIdFactory = createUniqueEntityId,
): WorldProject {
    const projectId = input.id ?? createId('project');
    const rootBranchId = input.rootBranchId ?? createId('branch', [projectId]);

    return {
        version: PROJECT_VERSION,
        id: projectId,
        name: input.name ?? '未命名世界',
        terrain: input.terrain
            ? cloneTerrainConfig(input.terrain)
            : createDefaultTerrainConfig(input.terrainSeed),
        countries: [],
        branches: [
            {
                id: rootBranchId,
                name: input.rootBranchName ?? '主世界线',
                events: [],
            },
        ],
        rootBranchId,
    };
}
