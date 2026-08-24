export class FrameRateWindow {
    private startedAt: number | null = null;
    private frames = 0;

    record(timestampMs: number): number | null {
        if (!Number.isFinite(timestampMs)) return null;
        if (this.startedAt === null) this.startedAt = timestampMs;
        this.frames++;
        const duration = timestampMs - this.startedAt;
        if (duration < 1_000) return null;
        const fps = this.frames / (duration / 1_000);
        this.startedAt = timestampMs;
        this.frames = 0;
        return Math.round(fps * 10) / 10;
    }
}
