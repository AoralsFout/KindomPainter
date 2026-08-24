import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { raycastRenderedContent, perspectiveWorldUnitsPerPixel } from './contentRaycast';
import { createGroundArrowGeometry } from './groundArrowGeometry';

const viewport = { left: 0, top: 0, width: 1000, height: 1000 };

function clientPoint(camera: THREE.Camera, point: THREE.Vector3): { x: number; y: number } {
    const projected = point.clone().project(camera);
    return {
        x: (projected.x + 1) * viewport.width / 2,
        y: (1 - projected.y) * viewport.height / 2,
    };
}

function testCamera(): THREE.PerspectiveCamera {
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    camera.position.set(0, 5, 5);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    return camera;
}

function terrainPick(point: THREE.Vector3) {
    return { worldX: point.x, worldY: point.y, worldZ: point.z, u: 0.5, v: 0.5 };
}

describe('rendered content raycast', () => {
    it('converts screen pixels to world distance at the picked depth', () => {
        const camera = new THREE.PerspectiveCamera(90, 1, 0.1, 100);
        camera.updateMatrixWorld();
        expect(perspectiveWorldUnitsPerPixel(camera, new THREE.Vector3(0, 0, -10), 1000)).toBeCloseTo(0.02);
    });

    it('hits only the rendered arrow triangles', () => {
        const camera = testCamera();
        const facilityRoot = new THREE.Group();
        const annotationRoot = new THREE.Group();
        const pathRoot = new THREE.Group();
        const data = createGroundArrowGeometry({ u: 0.4, v: 0.5 }, { u: 0.6, v: 0.5 }, () => 0)!;
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
        geometry.setIndex(data.indices);
        const arrow = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
        arrow.userData.annotationId = 'arrow';
        annotationRoot.add(arrow);

        const center = new THREE.Vector3(0, 0.006, 0);
        const inside = clientPoint(camera, center);
        expect(raycastRenderedContent({ camera, viewport, clientX: inside.x, clientY: inside.y, terrainPick: terrainPick(center), facilityRoot, annotationRoot, pathRoot })).toEqual({ kind: 'annotation', id: 'arrow' });

        const outside = new THREE.Vector3(0, 0.006, 0.2);
        const miss = clientPoint(camera, outside);
        expect(raycastRenderedContent({ camera, viewport, clientX: miss.x, clientY: miss.y, terrainPick: terrainPick(outside), facilityRoot, annotationRoot, pathRoot })).toBeNull();
    });

    it('selects the elevated facility icon but not its floating name', () => {
        const camera = testCamera();
        const facilityRoot = new THREE.Group();
        const annotationRoot = new THREE.Group();
        const pathRoot = new THREE.Group();
        const iconGeometry = new THREE.PlaneGeometry(0.5, 0.5);
        iconGeometry.rotateX(-Math.PI / 2);
        const icon = new THREE.Mesh(iconGeometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
        icon.position.y = 0.5;
        icon.userData.facilityId = 'facility';
        const name = new THREE.Sprite(new THREE.SpriteMaterial());
        name.position.y = 1.2;
        name.scale.set(1, 0.3, 1);
        facilityRoot.add(icon, name);
        facilityRoot.updateMatrixWorld(true);

        const iconPoint = new THREE.Vector3(0, 0.5, 0);
        const iconClient = clientPoint(camera, iconPoint);
        expect(raycastRenderedContent({ camera, viewport, clientX: iconClient.x, clientY: iconClient.y, terrainPick: terrainPick(iconPoint), facilityRoot, annotationRoot, pathRoot })).toEqual({ kind: 'facility', id: 'facility' });

        const namePoint = new THREE.Vector3(0, 1.2, 0);
        const nameClient = clientPoint(camera, namePoint);
        expect(raycastRenderedContent({ camera, viewport, clientX: nameClient.x, clientY: nameClient.y, terrainPick: terrainPick(namePoint), facilityRoot, annotationRoot, pathRoot })).toBeNull();

        iconGeometry.dispose();
        (icon.material as THREE.Material).dispose();
        (name.material as THREE.Material).dispose();
    });

    it('keeps path picking within two screen pixels of the rendered line', () => {
        const camera = testCamera();
        const facilityRoot = new THREE.Group();
        const annotationRoot = new THREE.Group();
        const pathRoot = new THREE.Group();
        const geometry = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(-1, 0.004, 0),
            new THREE.Vector3(1, 0.004, 0),
        ]);
        const path = new THREE.Line(geometry, new THREE.LineBasicMaterial());
        path.userData.pathId = 'path';
        pathRoot.add(path);
        const center = new THREE.Vector3(0, 0.004, 0);
        const onLine = clientPoint(camera, center);

        expect(raycastRenderedContent({ camera, viewport, clientX: onLine.x, clientY: onLine.y, terrainPick: terrainPick(center), facilityRoot, annotationRoot, pathRoot })).toEqual({ kind: 'path', id: 'path' });
        expect(raycastRenderedContent({ camera, viewport, clientX: onLine.x, clientY: onLine.y + 8, terrainPick: terrainPick(center), facilityRoot, annotationRoot, pathRoot })).toBeNull();
    });
});
