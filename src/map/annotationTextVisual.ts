import * as THREE from 'three';
import type { NormalizedPoint } from '@/domain/model';
import { MAP_HEIGHT, MAP_WIDTH } from './constants';

const TEXT_BASE_WORLD_HEIGHT = 0.4;
const TEXT_SURFACE_OFFSET = 0.012;

export interface AnnotationTextLayout {
    readonly worldWidth: number;
    readonly worldHeight: number;
}

export function annotationTextLayout(aspect: number, size: number): AnnotationTextLayout {
    const worldHeight = TEXT_BASE_WORLD_HEIGHT * size;
    return { worldWidth: worldHeight * aspect, worldHeight };
}

export function createGroundTextGeometry(
    anchor: NormalizedPoint,
    layout: AnnotationTextLayout,
    sampleHeight: (u: number, v: number) => number,
): THREE.PlaneGeometry {
    const segmentsWidth = Math.max(1, Math.min(32, Math.ceil(layout.worldWidth / 0.12)));
    const segmentsHeight = Math.max(1, Math.min(16, Math.ceil(layout.worldHeight / 0.12)));
    const geometry = new THREE.PlaneGeometry(
        layout.worldWidth,
        layout.worldHeight,
        segmentsWidth,
        segmentsHeight,
    );
    geometry.rotateX(-Math.PI / 2);
    const positions = geometry.attributes.position as THREE.BufferAttribute;
    for (let index = 0; index < positions.count; index++) {
        const u = anchor.u + positions.getX(index) / MAP_WIDTH;
        const v = anchor.v - positions.getZ(index) / MAP_HEIGHT;
        positions.setY(index, Math.max(0, sampleHeight(u, v)) + TEXT_SURFACE_OFFSET);
    }
    return geometry;
}
