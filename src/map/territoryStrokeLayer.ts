import * as THREE from 'three';
import type { NormalizedPoint } from '@/domain/model';
import { uvToWorldPoint } from './mapCoordinates';

export type TerritoryStrokeHeightSampler = (u: number, v: number) => number;

/** 瞬时画线只拥有自己的线几何与材质，不进入项目或领土格网。 */
export class TerritoryStrokeLayer {
    readonly material = new THREE.LineBasicMaterial({
        color: '#FFFFFF',
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        toneMapped: false,
    });
    readonly line: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;
    private points: readonly NormalizedPoint[] = Object.freeze([]);
    private sampleHeight: TerritoryStrokeHeightSampler;
    private disposed = false;

    constructor(sampleHeight: TerritoryStrokeHeightSampler) {
        this.sampleHeight = sampleHeight;
        this.line = new THREE.Line(new THREE.BufferGeometry(), this.material);
        this.line.renderOrder = 3;
        this.line.visible = false;
    }

    show(points: readonly NormalizedPoint[], color: string): void {
        if (this.disposed) return;
        this.points = Object.freeze(points.map((point) => ({ ...point })));
        this.material.color.set(color);
        this.rebuildGeometry();
    }

    reproject(sampleHeight: TerritoryStrokeHeightSampler): void {
        if (this.disposed) return;
        this.sampleHeight = sampleHeight;
        this.rebuildGeometry();
    }

    clear(): void {
        if (this.disposed) return;
        this.points = Object.freeze([]);
        const previous = this.line.geometry;
        this.line.geometry = new THREE.BufferGeometry();
        this.line.visible = false;
        previous.dispose();
    }

    dispose(): void {
        if (this.disposed) return;
        this.clear();
        this.disposed = true;
        this.line.geometry.dispose();
        this.material.dispose();
    }

    private rebuildGeometry(): void {
        const positions = new Float32Array(this.points.length * 3);
        this.points.forEach((point, index) => {
            const world = uvToWorldPoint(point);
            positions[index * 3] = world.x;
            positions[index * 3 + 1] = Math.max(
                0,
                this.sampleHeight(point.u, point.v),
            ) + 0.012;
            positions[index * 3 + 2] = world.z;
        });
        const next = new THREE.BufferGeometry();
        next.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const previous = this.line.geometry;
        this.line.geometry = next;
        this.line.visible = this.points.length >= 2;
        previous.dispose();
    }
}
