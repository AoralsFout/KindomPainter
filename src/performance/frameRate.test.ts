import { describe, expect, it } from 'vitest';
import { FrameRateWindow } from './frameRate';

describe('frame rate window', () => {
    it('reports a stable one-second frame window and then resets', () => {
        const window = new FrameRateWindow();
        let result: number | null = null;
        for (let frame = 0; frame <= 60; frame++) result = window.record(frame * (1_000 / 60));
        expect(result).toBe(61);
        expect(window.record(1_100)).toBeNull();
    });

    it('ignores non-finite timestamps', () => {
        expect(new FrameRateWindow().record(Number.NaN)).toBeNull();
    });
});
