import * as THREE from 'three';
import type { Facility, FacilityKind } from '@/domain/model';
import { uvToWorldPoint } from './mapCoordinates';

type HeightSampler = (u: number, v: number) => number;

const COLORS: Readonly<Record<FacilityKind, number>> = Object.freeze({
    city: 0xf5c15d,
    capital: 0xffdf4d,
    ruin: 0x9aa3ad,
    fortress: 0xc75b4b,
});

function markerGeometry(kind: FacilityKind): THREE.BufferGeometry {
    if (kind === 'capital') return new THREE.ConeGeometry(0.075, 0.18, 5);
    if (kind === 'fortress') return new THREE.BoxGeometry(0.14, 0.14, 0.14);
    if (kind === 'ruin') return new THREE.OctahedronGeometry(0.08, 0);
    return new THREE.SphereGeometry(0.075, 12, 8);
}

export class FacilityLayer {
    readonly group = new THREE.Group();
    private facilities: readonly Facility[] = [];
    private selectedId: string | null = null;
    private disposed = false;

    constructor(private sampleHeight: HeightSampler) {
        this.group.renderOrder = 9;
    }

    show(facilities: readonly Facility[], selectedId: string | null = null): void {
        if (this.disposed) return;
        this.facilities = facilities;
        this.selectedId = selectedId;
        this.rebuild();
    }

    reproject(sampleHeight: HeightSampler): void {
        this.sampleHeight = sampleHeight;
        this.rebuild();
    }

    clear(): void {
        for (const child of [...this.group.children]) {
            const mesh = child as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
            mesh.geometry.dispose();
            mesh.material.dispose();
            this.group.remove(mesh);
        }
    }

    dispose(): void {
        if (this.disposed) return;
        this.clear();
        this.disposed = true;
    }

    private rebuild(): void {
        this.clear();
        for (const facility of this.facilities) {
            const selected = facility.id === this.selectedId;
            const material = new THREE.MeshBasicMaterial({
                color: selected ? 0xffffff : COLORS[facility.kind],
                depthTest: true,
                depthWrite: false,
                toneMapped: false,
            });
            const mesh = new THREE.Mesh(markerGeometry(facility.kind), material);
            const world = uvToWorldPoint(facility.position);
            mesh.position.set(
                world.x,
                Math.max(0, this.sampleHeight(facility.position.u, facility.position.v)) + 0.1,
                world.z,
            );
            if (selected) mesh.scale.setScalar(1.35);
            mesh.renderOrder = 9;
            mesh.userData.facilityId = facility.id;
            this.group.add(mesh);
        }
    }
}
