import type { MapCameraController } from './cameraController';

export class MapInputController {
    private dragMode: 'pan-left' | 'pan-right' | 'rotate' | null = null;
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
        host.addEventListener('pointercancel', this.handlePointerUp);
        canvas.addEventListener('wheel', this.handleWheel, { passive: false });
    }

    dispose(): void {
        if (this.disposed) return;
        this.disposed = true;
        this.dragMode = null;
        this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
        this.host.removeEventListener('pointermove', this.handlePointerMove);
        this.host.removeEventListener('pointerup', this.handlePointerUp);
        this.host.removeEventListener('pointercancel', this.handlePointerUp);
        this.canvas.removeEventListener('wheel', this.handleWheel);
    }

    setPanEnabled(enabled: boolean): void {
        this.panEnabled = enabled;
        if (!enabled && this.dragMode === 'pan-left') this.dragMode = null;
    }

    private readonly handlePointerDown = (event: PointerEvent): void => {
        if (event.button === 0 && this.panEnabled) this.dragMode = 'pan-left';
        else if (event.button === 2) this.dragMode = 'pan-right';
        else if (event.button === 1) this.dragMode = 'rotate';
        else return;
        if (event.button !== 0) event.preventDefault();
        this.lastClientX = event.clientX;
        this.lastClientY = event.clientY;
    };

    private readonly handlePointerMove = (event: PointerEvent): void => {
        if (!this.dragMode) return;
        if (this.dragMode === 'pan-left' && !this.panEnabled) {
            this.dragMode = null;
            return;
        }
        const deltaX = event.clientX - this.lastClientX;
        const deltaY = event.clientY - this.lastClientY;
        this.lastClientX = event.clientX;
        this.lastClientY = event.clientY;
        if (this.dragMode === 'rotate') this.cameraController.rotate(deltaX, deltaY);
        else this.cameraController.panFromPointer(
                event.clientX,
                event.clientY,
                deltaX,
                deltaY,
                this.canvas.getBoundingClientRect(),
            );
    };

    private readonly handlePointerUp = (): void => {
        this.dragMode = null;
    };

    private readonly handleWheel = (event: WheelEvent): void => {
        event.preventDefault();
        this.cameraController.zoom(event.deltaY);
    };
}
