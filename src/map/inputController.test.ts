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

    it('does not start camera panning while a drawing tool owns the pointer', () => {
        const canvasTarget = fakeEventTarget();
        const windowTarget = fakeEventTarget();
        const cameraController = { panFromPointer: vi.fn(), zoom: vi.fn() };
        const controller = new MapInputController(
            canvasTarget as unknown as HTMLCanvasElement,
            cameraController as unknown as MapCameraController,
            windowTarget as unknown as Window,
        );
        const pointerDown = canvasTarget.addEventListener.mock.calls
            .find(([name]) => name === 'pointerdown')![1];
        const pointerMove = windowTarget.addEventListener.mock.calls
            .find(([name]) => name === 'pointermove')![1];

        controller.setPanEnabled(false);
        pointerDown({ button: 0, clientX: 10, clientY: 20 });
        pointerMove({ clientX: 30, clientY: 40 });

        expect(cameraController.panFromPointer).not.toHaveBeenCalled();
        controller.dispose();
    });
});
