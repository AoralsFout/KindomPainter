import { describe, expect, it, vi } from 'vitest';
import type { MapCameraController } from './cameraController';
import { MapInputController } from './inputController';

function fakeEventTarget() {
    return {
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        getBoundingClientRect: vi.fn(),
    };
}

describe('map input controller', () => {
    it('owns and releases every event listener exactly once', () => {
        const canvasTarget = fakeEventTarget();
        const windowTarget = fakeEventTarget();
        const controller = new MapInputController(
            canvasTarget as unknown as HTMLCanvasElement,
            {} as MapCameraController,
            windowTarget as unknown as Window,
        );

        expect(canvasTarget.addEventListener.mock.calls.map(([name]) => name)).toEqual([
            'pointerdown',
            'wheel',
        ]);
        expect(windowTarget.addEventListener.mock.calls.map(([name]) => name)).toEqual([
            'pointermove',
            'pointerup',
        ]);

        controller.dispose();
        controller.dispose();

        expect(canvasTarget.removeEventListener).toHaveBeenCalledTimes(2);
        expect(windowTarget.removeEventListener).toHaveBeenCalledTimes(2);
    });
});
