import type { MapCameraController } from './cameraController';

export class MapInputController {
    private dragging = false;
    private lastClientX = 0;
    private lastClientY = 0;
    private panEnabled = true;
    private disposed = false;

    constructor(
        private readonly canvas: HTMLCanvasElement,
        private readonly cameraController: MapCameraController,
        private readonly host: Window = window,
    ) {
        canvas.addEventListener('pointerdown', this.handlePointerDown);
        host.addEventListener('pointermove', this.handlePointerMove);
        host.addEventListener('pointerup', this.handlePointerUp);
        canvas.addEventListener('wheel', this.handleWheel, { passive: false });
    }

    dispose(): void {
        if (this.disposed) return;
        this.disposed = true;
        this.dragging = false;
        this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
        this.host.removeEventListener('pointermove', this.handlePointerMove);
        this.host.removeEventListener('pointerup', this.handlePointerUp);
        this.canvas.removeEventListener('wheel', this.handleWheel);
    }

    setPanEnabled(enabled: boolean): void {
        this.panEnabled = enabled;
        if (!enabled) this.dragging = false;
    }

    private readonly handlePointerDown = (event: PointerEvent): void => {
        if (event.button !== 0 || !this.panEnabled) return;
        this.dragging = true;
        this.lastClientX = event.clientX;
        this.lastClientY = event.clientY;
    };

    private readonly handlePointerMove = (event: PointerEvent): void => {
        if (!this.dragging) return;
        if (!this.panEnabled) {
            this.dragging = false;
            return;
        }
        const deltaX = event.clientX - this.lastClientX;
        const deltaY = event.clientY - this.lastClientY;
        this.lastClientX = event.clientX;
        this.lastClientY = event.clientY;
        this.cameraController.panFromPointer(
            event.clientX,
            event.clientY,
            deltaX,
            deltaY,
            this.canvas.getBoundingClientRect(),
        );
    };

    private readonly handlePointerUp = (): void => {
        this.dragging = false;
    };

    private readonly handleWheel = (event: WheelEvent): void => {
        event.preventDefault();
        this.cameraController.zoom(event.deltaY);
    };
}
