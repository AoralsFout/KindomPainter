import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmptyWorldProject } from '@/domain/project';
import { DebouncedProjectSaver, type ProjectStorage } from './projectStorage';

describe('DebouncedProjectSaver', () => {
    beforeEach(() => vi.useFakeTimers());

    it('coalesces rapid changes and saves only the latest project', async () => {
        const save = vi.fn(async () => undefined);
        const storage: ProjectStorage = { load: async () => null, save };
        const saver = new DebouncedProjectSaver(storage, 400);
        const first = createEmptyWorldProject({ id: 'first' });
        const latest = createEmptyWorldProject({ id: 'latest' });
        saver.schedule(first); saver.schedule(latest);
        await vi.advanceTimersByTimeAsync(399);
        expect(save).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(save).toHaveBeenCalledOnce();
        expect(save).toHaveBeenCalledWith(latest);
    });

    it('reports storage failure without throwing into the editor', async () => {
        const failure = new Error('quota');
        const onError = vi.fn();
        const storage: ProjectStorage = { load: async () => null, save: async () => { throw failure; } };
        const saver = new DebouncedProjectSaver(storage, 1, () => undefined, onError);
        saver.schedule(createEmptyWorldProject());
        await vi.advanceTimersByTimeAsync(1);
        expect(onError).toHaveBeenCalledWith(failure);
    });
});
