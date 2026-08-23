import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
    CAMERA_HEIGHT_MAX,
    CAMERA_HEIGHT_MIN,
    CAMERA_TILT_MAX,
    CAMERA_TILT_MIN,
} from './constants';
import { cameraTiltForHeight, MapCameraController } from './cameraController';

describe('map camera controller', () => {
    it('maps height to the original top-down and tilted limits', () => {
        expect(cameraTiltForHeight(CAMERA_HEIGHT_MIN)).toBe(CAMERA_TILT_MAX);
        expect(cameraTiltForHeight(CAMERA_HEIGHT_MAX)).toBe(CAMERA_TILT_MIN);
        expect(cameraTiltForHeight(-100)).toBe(CAMERA_TILT_MAX);
        expect(cameraTiltForHeight(100)).toBe(CAMERA_TILT_MIN);
    });

    it('zooms exponentially and clamps to the supported height range', () => {
        const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
        const controller = new MapCameraController(camera);

        controller.zoom(-1000);
        expect(controller.currentHeight).toBeCloseTo(CAMERA_HEIGHT_MAX * Math.exp(-1));
        controller.zoom(-100000);
        expect(controller.currentHeight).toBe(CAMERA_HEIGHT_MIN);
        controller.zoom(100000);
        expect(controller.currentHeight).toBe(CAMERA_HEIGHT_MAX);
    });

    it('places the initial camera above the map target', () => {
        const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
        const controller = new MapCameraController(camera);

        expect(controller.target.toArray()).toEqual([0, 0, 0]);
        expect(camera.position.toArray()).toEqual([0, CAMERA_HEIGHT_MAX, 0]);
    });

    it('rotates only around the vertical axis while preserving height and look target', () => {
        const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
        const controller = new MapCameraController(camera);
        controller.zoom(-500);
        const before = camera.position.clone();

        controller.rotate(30);

        expect(controller.currentAzimuth).not.toBe(0);
        expect(camera.position.y).toBe(before.y);
        expect(camera.position.equals(before)).toBe(false);
        const direction = new THREE.Vector3();
        camera.getWorldDirection(direction);
        const expected = controller.target.clone().sub(camera.position).normalize();
        expect(direction.distanceTo(expected)).toBeLessThan(1e-8);
    });

    it('does not change the camera when the horizontal drag delta is zero', () => {
        const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
        const controller = new MapCameraController(camera);
        const before = camera.position.clone();

        controller.rotate(0);

        expect(camera.position.toArray()).toEqual(before.toArray());
        expect(controller.currentAzimuth).toBe(0);
    });
});
