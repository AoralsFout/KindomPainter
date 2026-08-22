import type { TerrainConfig } from '@/domain/terrain';
import type { TerritoryDerivedData } from './derivedData';

export interface TerritoryDerivedWorkerRequest {
    readonly type: 'generate-territory-derived-data';
    readonly requestId: number;
    readonly terrain: TerrainConfig;
}

export type TerritoryDerivedWorkerResponse =
    | {
        readonly type: 'territory-derived-data-ready';
        readonly requestId: number;
        readonly data: TerritoryDerivedData;
    }
    | {
        readonly type: 'territory-derived-data-failed';
        readonly requestId: number;
        readonly message: string;
    };
