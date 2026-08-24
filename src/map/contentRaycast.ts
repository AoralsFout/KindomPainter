import * as THREE from 'three';
import type { ViewportRect } from './cameraController';
import { clientToNdc } from './mapCoordinates';
import type { TerrainPickResult } from './terrainPicker';

const PATH_PICK_RADIUS_PX = 2;

export type RenderedContentPick =
    | { readonly kind: 'facility'; readonly id: string }
    | { readonly kind: 'annotation'; readonly id: string }
    | { readonly kind: 'path'; readonly id: string };

export function perspectiveWorldUnitsPerPixel(
    camera: THREE.PerspectiveCamera,
    worldPoint: THREE.Vector3,
    viewportHeight: number,
): number {
    camera.updateMatrixWorld();
    const viewPoint = worldPoint.clone().applyMatrix4(camera.matrixWorldInverse);
    const depth = Math.max(Number.EPSILON, -viewPoint.z);
    const visibleHeight = 2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    return visibleHeight / Math.max(1, viewportHeight);
}

function closestTaggedId(
    intersections: readonly THREE.Intersection[],
    key: 'facilityId' | 'annotationId' | 'pathId',
): string | null {
    for (const intersection of intersections) {
        let object: THREE.Object3D | null = intersection.object;
        while (object) {
            const id = object.userData[key];
            if (typeof id === 'string') return id;
            object = object.parent;
        }
    }
    return null;
}

export function raycastRenderedContent(input: {
    readonly camera: THREE.PerspectiveCamera;
    readonly viewport: ViewportRect;
    readonly clientX: number;
    readonly clientY: number;
    readonly terrainPick: TerrainPickResult;
    readonly facilityRoot: THREE.Object3D;
    readonly annotationRoot: THREE.Object3D;
    readonly pathRoot: THREE.Object3D;
}): RenderedContentPick | null {
    const ndc = clientToNdc(input.clientX, input.clientY, input.viewport);
    input.camera.updateMatrixWorld();
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), input.camera);

    const facilityId = closestTaggedId(
        input.facilityRoot.visible ? raycaster.intersectObject(input.facilityRoot, true) : [],
        'facilityId',
    );
    if (facilityId) return { kind: 'facility', id: facilityId };

    const annotationId = closestTaggedId(
        input.annotationRoot.visible ? raycaster.intersectObject(input.annotationRoot, true) : [],
        'annotationId',
    );
    if (annotationId) return { kind: 'annotation', id: annotationId };

    const surfacePoint = new THREE.Vector3(
        input.terrainPick.worldX,
        input.terrainPick.worldY,
        input.terrainPick.worldZ,
    );
    raycaster.params.Line = {
        threshold: perspectiveWorldUnitsPerPixel(
            input.camera,
            surfacePoint,
            input.viewport.height,
        ) * PATH_PICK_RADIUS_PX,
    };
    const pathId = closestTaggedId(
        input.pathRoot.visible ? raycaster.intersectObject(input.pathRoot, true) : [],
        'pathId',
    );
    return pathId ? { kind: 'path', id: pathId } : null;
}
