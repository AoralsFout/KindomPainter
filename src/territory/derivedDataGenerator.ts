import { cloneTerrainConfig, type TerrainConfig } from '@/domain/terrain';
import type { TerritoryDerivedData } from './derivedData';
import type {
    TerritoryDerivedWorkerRequest,
    TerritoryDerivedWorkerResponse,
} from './derivedDataWorkerProtocol';

export interface TerritoryDerivedDataGenerator {
    generate(config: TerrainConfig): Promise<TerritoryDerivedData>;
    cancel?(): void;
    dispose?(): void;
}

interface ActiveWorkerRequest {
    readonly worker: Worker;
    readonly reject: (reason: Error) => void;
}

function supersededError(): Error {
    const error = new Error('领土派生请求已被更新配置取代');
    error.name = 'AbortError';
    return error;
}

/** 每次只运行最新 Worker；新配置会终止仍在计算的旧 Worker。 */
export class WorkerTerritoryDerivedDataGenerator implements TerritoryDerivedDataGenerator {
    private nextRequestId = 1;
    private active: ActiveWorkerRequest | null = null;

    generate(config: TerrainConfig): Promise<TerritoryDerivedData> {
        this.cancelActive();
        const requestId = this.nextRequestId++;
        const worker = new Worker(new URL('./derivedData.worker.ts', import.meta.url), {
            type: 'module',
            name: 'territory-derived-data',
        });

        return new Promise<TerritoryDerivedData>((resolve, reject) => {
            const finish = (): void => {
                if (this.active?.worker === worker) this.active = null;
                worker.terminate();
            };
            this.active = { worker, reject };
            worker.onmessage = (event: MessageEvent<TerritoryDerivedWorkerResponse>): void => {
                const response = event.data;
                if (response.requestId !== requestId) return;
                finish();
                if (response.type === 'territory-derived-data-ready') {
                    resolve(response.data);
                } else {
                    reject(new Error(response.message));
                }
            };
            worker.onerror = (event): void => {
                finish();
                reject(new Error(event.message || '领土派生 Worker 运行失败'));
            };
            const request: TerritoryDerivedWorkerRequest = {
                type: 'generate-territory-derived-data',
                requestId,
                terrain: cloneTerrainConfig(config),
            };
            worker.postMessage(request);
        });
    }

    dispose(): void {
        this.cancel();
    }

    cancel(): void {
        this.cancelActive();
    }

    private cancelActive(): void {
        const active = this.active;
        if (!active) return;
        this.active = null;
        active.worker.terminate();
        active.reject(supersededError());
    }
}
