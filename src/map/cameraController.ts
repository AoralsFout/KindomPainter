import * as THREE from 'three';
import {
    CAMERA_HEIGHT_MAX,
    CAMERA_HEIGHT_MIN,
    CAMERA_INITIAL_HEIGHT,
    CAMERA_TILT_MAX,
    CAMERA_TILT_MIN,
    CAMERA_TILT_ROTATE_MAX,
    CAMERA_ROTATE_SPEED,
    CAMERA_ZOOM_SPEED,
    MAP_HEIGHT,
    MAP_WIDTH,
} from './constants';

export interface ViewportRect {
    left: number;
    top: number;
    width: number;
    height: number;
}

export function cameraTiltForHeight(height: number): number {
    const progress = THREE.MathUtils.clamp(
        (height - CAMERA_HEIGHT_MIN) / (CAMERA_HEIGHT_MAX - CAMERA_HEIGHT_MIN),
        0,
        1,
    );
    return THREE.MathUtils.lerp(CAMERA_TILT_MAX, CAMERA_TILT_MIN, progress);
}

export class MapCameraController {
    readonly target = new THREE.Vector3(0, 0, 0);
    private height = CAMERA_INITIAL_HEIGHT;
    private azimuth = 0;
    private tiltOffset = 0;
    private readonly raycaster = new THREE.Raycaster();
    private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    private readonly groundPoint = new THREE.Vector3();

    constructor(readonly camera: THREE.PerspectiveCamera) {
        this.placeCamera();
    }

    get currentHeight(): number {
        return this.height;
    }

    get currentAzimuth(): number {
        return this.azimuth;
    }

    zoom(deltaY: number): void {
        this.height = THREE.MathUtils.clamp(
            this.height * Math.exp(deltaY * CAMERA_ZOOM_SPEED),
            CAMERA_HEIGHT_MIN,
            CAMERA_HEIGHT_MAX,
        );
        this.placeCamera();
    }

    rotate(deltaX: number, deltaY: number): void {
        this.azimuth -= deltaX * CAMERA_ROTATE_SPEED;
        const baseTilt = cameraTiltForHeight(this.height);
        this.tiltOffset = THREE.MathUtils.clamp(
            this.tiltOffset + deltaY * CAMERA_ROTATE_SPEED,
            -baseTilt,
            CAMERA_TILT_ROTATE_MAX - baseTilt,
        );
        this.placeCamera();
    }

    panFromPointer(
        clientX: number,
        clientY: number,
        deltaX: number,
        deltaY: number,
        rect: ViewportRect,
    ): void {
        const width = rect.width || 1;
        const height = rect.height || 1;
        const ndc = new THREE.Vector2(
            ((clientX - rect.left) / width) * 2 - 1,
            -(((clientY - rect.top) / height) * 2 - 1),
        );
        const currentGround = this.groundAt(ndc);
        const previousGround = this.groundAt(new THREE.Vector2(
            ndc.x + (2 * deltaX) / width,
            ndc.y - (2 * deltaY) / height,
        ));
        if (!currentGround || !previousGround) return;

        this.target.add(currentGround.sub(previousGround));
        this.placeCamera();
    }

    private groundAt(ndc: THREE.Vector2): THREE.Vector3 | null {
        this.raycaster.setFromCamera(ndc, this.camera);
        const hit = this.raycaster.ray.intersectPlane(this.groundPlane, this.groundPoint);
        return hit ? hit.clone() : null;
    }

    private placeCamera(): void {
        const tilt = THREE.MathUtils.clamp(
            cameraTiltForHeight(this.height) + this.tiltOffset,
            CAMERA_TILT_MIN,
            CAMERA_TILT_ROTATE_MAX,
        );
        const depthOffset = this.height * Math.tan(tilt);
        this.target.x = THREE.MathUtils.clamp(this.target.x, -MAP_WIDTH / 2, MAP_WIDTH / 2);
        this.target.z = THREE.MathUtils.clamp(
            this.target.z,
            -MAP_HEIGHT / 2 - depthOffset,
            MAP_HEIGHT / 2 - depthOffset,
        );
        this.camera.position.set(
            this.target.x + Math.sin(this.azimuth) * depthOffset,
            this.target.y + this.height,
            this.target.z + Math.cos(this.azimuth) * depthOffset,
        );
        this.camera.lookAt(this.target);
        this.camera.updateMatrixWorld();
    }
}
