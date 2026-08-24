import * as THREE from 'three';
import type { NormalizedPoint } from '@/domain/model';
import { MAP_HEIGHT, MAP_WIDTH } from './constants';

const TEXT_BASE_WORLD_HEIGHT = 0.4;
const TEXT_SURFACE_OFFSET = 0.012;
const FLOATING_TEXT_SURFACE_OFFSET = 0.055;
const FLOATING_TEXT_BASE_OFFSET = 0.12;
const FLOATING_TEXT_LEADER_GAP = 0.12;

export interface AnnotationTextLayout {
    readonly worldWidth: number;
    readonly worldHeight: number;
}

export interface FloatingAnnotationVerticalLayout {
    readonly labelCenterY: number;
    readonly leaderStartY: number;
    readonly leaderEndY: number;
}

export function annotationTextLayout(aspect: number, size: number): AnnotationTextLayout {
    const worldHeight = TEXT_BASE_WORLD_HEIGHT * size;
    return { worldWidth: worldHeight * aspect, worldHeight };
}

export function floatingAnnotationVerticalLayout(
    surfaceY: number,
    layout: AnnotationTextLayout,
    size: number,
): FloatingAnnotationVerticalLayout {
    const leaderStartY = surfaceY + TEXT_SURFACE_OFFSET;
    const originalCenterY = surfaceY + FLOATING_TEXT_SURFACE_OFFSET + FLOATING_TEXT_BASE_OFFSET * size;
    const clearCenterY = leaderStartY + layout.worldHeight / 2 + FLOATING_TEXT_LEADER_GAP * size;
    const labelCenterY = Math.max(originalCenterY, clearCenterY);
    return {
        labelCenterY,
        leaderStartY,
        leaderEndY: labelCenterY - layout.worldHeight / 2,
    };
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
