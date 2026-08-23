import { decodeWorldProject, encodeWorldProject } from '@/domain/codec';
import type { WorldProject } from '@/domain/model';

export interface ProjectStorage {
    load(): Promise<WorldProject | null>;
    save(project: WorldProject): Promise<void>;
}

const DATABASE_NAME = 'kingdom-painter';
const STORE_NAME = 'projects';
const CURRENT_PROJECT_KEY = 'current-project';

export class IndexedDbProjectStorage implements ProjectStorage {
    constructor(private readonly factory: IDBFactory = indexedDB) {}

    async load(): Promise<WorldProject | null> {
        const database = await this.open();
        try {
            const json = await this.request<string | undefined>(database.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(CURRENT_PROJECT_KEY));
            return json === undefined ? null : decodeWorldProject(json);
        } finally {
            database.close();
        }
    }

    async save(project: WorldProject): Promise<void> {
        const json = encodeWorldProject(project);
        const database = await this.open();
        try {
            const transaction = database.transaction(STORE_NAME, 'readwrite');
            transaction.objectStore(STORE_NAME).put(json, CURRENT_PROJECT_KEY);
            await new Promise<void>((resolve, reject) => {
                transaction.oncomplete = () => resolve();
                transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB 写入失败'));
                transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB 写入已中止'));
            });
        } finally {
            database.close();
        }
    }

    private open(): Promise<IDBDatabase> {
        return new Promise((resolve, reject) => {
            const request = this.factory.open(DATABASE_NAME, 1);
            request.onupgradeneeded = () => {
                if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME);
            };
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error ?? new Error('无法打开 IndexedDB'));
            request.onblocked = () => reject(new Error('IndexedDB 升级被其他页面阻止'));
        });
    }

    private request<T>(request: IDBRequest<T>): Promise<T> {
        return new Promise((resolve, reject) => {
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error ?? new Error('IndexedDB 请求失败'));
        });
    }
}

export class DebouncedProjectSaver {
    private timer: ReturnType<typeof setTimeout> | null = null;
    private pending: WorldProject | null = null;

    constructor(
        private readonly storage: ProjectStorage,
        private readonly delayMs = 500,
        private readonly onSaved: () => void = () => undefined,
        private readonly onError: (error: unknown) => void = () => undefined,
    ) {}

    schedule(project: WorldProject): void {
        this.pending = project;
        if (this.timer !== null) clearTimeout(this.timer);
        this.timer = setTimeout(() => void this.flush(), this.delayMs);
    }

    async flush(): Promise<void> {
        if (this.timer !== null) clearTimeout(this.timer);
        this.timer = null;
        const project = this.pending;
        this.pending = null;
        if (!project) return;
        try { await this.storage.save(project); this.onSaved(); }
        catch (error) { this.onError(error); }
    }

    dispose(): void { if (this.timer !== null) clearTimeout(this.timer); this.timer = null; this.pending = null; }
}
