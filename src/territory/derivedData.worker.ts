import { createTerritoryDerivedData } from './derivedData';
import type {
    TerritoryDerivedWorkerRequest,
    TerritoryDerivedWorkerResponse,
} from './derivedDataWorkerProtocol';

interface TerritoryWorkerScope {
    onmessage: ((event: MessageEvent<TerritoryDerivedWorkerRequest>) => void) | null;
    postMessage(message: TerritoryDerivedWorkerResponse, transfer?: Transferable[]): void;
}

const workerScope = self as unknown as TerritoryWorkerScope;

workerScope.onmessage = (event): void => {
    const request = event.data;
    if (request.type !== 'generate-territory-derived-data') return;
    try {
        const data = createTerritoryDerivedData(request.terrain);
        workerScope.postMessage({
            type: 'territory-derived-data-ready',
            requestId: request.requestId,
            data,
        }, [
            data.landMask.bits.buffer as ArrayBuffer,
            data.landComponents.labels.buffer as ArrayBuffer,
        ]);
    } catch (error) {
        workerScope.postMessage({
            type: 'territory-derived-data-failed',
            requestId: request.requestId,
            message: error instanceof Error ? error.message : String(error),
        });
    }
};
