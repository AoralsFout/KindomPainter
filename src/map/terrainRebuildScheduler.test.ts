import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDefaultTerrainConfig } from '@/domain/terrain';
import { TerrainRebuildScheduler } from './terrainRebuildScheduler';

afterEach(() => {
    vi.useRealTimers();
});

describe('terrain rebuild scheduler', () => {
    it('coalesces rapid changes and rebuilds only the latest snapshot', () => {
        vi.useFakeTimers();
        const rebuild = vi.fn();
        const scheduler = new TerrainRebuildScheduler(rebuild, 100);
        const first = createDefaultTerrainConfig('first');
        const latest = createDefaultTerrainConfig('latest');

        scheduler.schedule(first, { segmentsWidth: 1280, segmentsHeight: 896 });
        scheduler.schedule(latest, { segmentsWidth: 160, segmentsHeight: 112 });
        latest.seed = 'mutated-after-schedule';
        vi.advanceTimersByTime(99);
        expect(rebuild).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);

        expect(rebuild).toHaveBeenCalledTimes(1);
        expect(rebuild).toHaveBeenCalledWith(
            expect.objectContaining({ seed: 'latest' }),
            { segmentsWidth: 160, segmentsHeight: 112 },
        );
    });

    it('cancels pending work when disposed', () => {
        vi.useFakeTimers();
        const rebuild = vi.fn();
        const scheduler = new TerrainRebuildScheduler(rebuild, 100);

        scheduler.schedule(createDefaultTerrainConfig(), { segmentsWidth: 160, segmentsHeight: 112 });
        scheduler.dispose();
        vi.runAllTimers();

        expect(rebuild).not.toHaveBeenCalled();
    });
});
