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
            'contextmenu',
            'wheel',
        ]);
        expect(windowTarget.addEventListener.mock.calls.map(([name]) => name)).toEqual([
            'pointermove',
            'pointerup',
            'pointercancel',
        ]);

        controller.dispose();
        controller.dispose();

        expect(canvasTarget.removeEventListener).toHaveBeenCalledTimes(3);
        expect(windowTarget.removeEventListener).toHaveBeenCalledTimes(3);
    });

    it('does not start camera panning while a drawing tool owns the pointer', () => {
        const canvasTarget = fakeEventTarget();
        const windowTarget = fakeEventTarget();
        const cameraController = { panFromPointer: vi.fn(), rotate: vi.fn(), zoom: vi.fn() };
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

    it('keeps right-button pan and middle-button rotation available in drawing modes', () => {
        const canvasTarget = fakeEventTarget();
        const windowTarget = fakeEventTarget();
        canvasTarget.getBoundingClientRect.mockReturnValue({ left: 0, top: 0, width: 100, height: 100 });
        const cameraController = { panFromPointer: vi.fn(), rotate: vi.fn(), zoom: vi.fn() };
        const controller = new MapInputController(canvasTarget as unknown as HTMLCanvasElement, cameraController as unknown as MapCameraController, windowTarget as unknown as Window);
        const pointerDown = canvasTarget.addEventListener.mock.calls.find(([name]) => name === 'pointerdown')![1];
        const pointerMove = windowTarget.addEventListener.mock.calls.find(([name]) => name === 'pointermove')![1];
        const pointerUp = windowTarget.addEventListener.mock.calls.find(([name]) => name === 'pointerup')![1];
        controller.setPanEnabled(false);

        const rightDown = { button: 2, clientX: 10, clientY: 20, preventDefault: vi.fn() };
        const rightMove = { clientX: 20, clientY: 30, preventDefault: vi.fn() };
        const rightUp = { preventDefault: vi.fn() };
        pointerDown(rightDown);
        pointerMove(rightMove);
        expect(cameraController.panFromPointer).toHaveBeenCalledOnce();
        expect(rightDown.preventDefault).toHaveBeenCalledOnce();
        expect(rightMove.preventDefault).toHaveBeenCalledOnce();
        pointerUp(rightUp);
        expect(rightUp.preventDefault).toHaveBeenCalledOnce();
        const middleDown = { button: 1, clientX: 20, clientY: 30, preventDefault: vi.fn() };
        const middleMove = { clientX: 30, clientY: 15, preventDefault: vi.fn() };
        pointerDown(middleDown);
        pointerMove(middleMove);
        expect(cameraController.rotate).toHaveBeenCalledWith(10);
        expect(middleDown.preventDefault).toHaveBeenCalledOnce();
        expect(middleMove.preventDefault).toHaveBeenCalledOnce();
        controller.dispose();
    });

    it('blocks the canvas context menu without swallowing unsupported mouse buttons', () => {
        const canvasTarget = fakeEventTarget();
        const windowTarget = fakeEventTarget();
        const controller = new MapInputController(
            canvasTarget as unknown as HTMLCanvasElement,
            { panFromPointer: vi.fn(), rotate: vi.fn(), zoom: vi.fn() } as unknown as MapCameraController,
            windowTarget as unknown as Window,
        );
        const pointerDown = canvasTarget.addEventListener.mock.calls.find(([name]) => name === 'pointerdown')![1];
        const contextMenu = canvasTarget.addEventListener.mock.calls.find(([name]) => name === 'contextmenu')![1];
        const sideButton = { button: 3, clientX: 0, clientY: 0, preventDefault: vi.fn() };
        const menuEvent = { preventDefault: vi.fn() };

        pointerDown(sideButton);
        contextMenu(menuEvent);

        expect(sideButton.preventDefault).not.toHaveBeenCalled();
        expect(menuEvent.preventDefault).toHaveBeenCalledOnce();
        controller.dispose();
    });
});
