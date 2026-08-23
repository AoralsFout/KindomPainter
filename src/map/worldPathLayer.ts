import * as THREE from 'three';
import type { PathKind, WorldPath } from '@/domain/model';
import { uvToWorldPoint } from './mapCoordinates';

const PATH_COLORS: Readonly<Record<PathKind, number>> = Object.freeze({
    road: 0x6f4d2d,
    'trade-route': 0xf0a33b,
    'sea-route': 0x62d4ef,
    river: 0x3d91e8,
    'border-note': 0xe4e8ef,
});

export class WorldPathLayer {
    readonly group = new THREE.Group();
    private paths: readonly WorldPath[] = [];
    private selectedId: string | null = null;
    private disposed = false;

    constructor(private sampleHeight: (u: number, v: number) => number) {
        this.group.renderOrder = 8;
    }

    show(paths: readonly WorldPath[], selectedId: string | null): void {
        if (this.disposed) return;
        this.paths = paths;
        this.selectedId = selectedId;
        this.rebuild();
    }

    reproject(sampleHeight: (u: number, v: number) => number): void {
        this.sampleHeight = sampleHeight;
        this.rebuild();
    }

    clear(): void {
        for (const child of [...this.group.children]) {
            const line = child as THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;
            line.geometry.dispose();
            line.material.dispose();
            this.group.remove(line);
        }
    }

    dispose(): void {
        if (this.disposed) return;
        this.clear();
        this.disposed = true;
    }

    private rebuild(): void {
        this.clear();
        for (const path of this.paths) {
            const positions = new Float32Array(path.points.length * 3);
            path.points.forEach((point, index) => {
                const world = uvToWorldPoint(point);
                positions[index * 3] = world.x;
                // 只保留避免深度闪烁所需的极小偏移，视觉上贴合地形/海面。
                positions[index * 3 + 1] = Math.max(0, this.sampleHeight(point.u, point.v)) + 0.004;
                positions[index * 3 + 2] = world.z;
            });
            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
            const selected = path.id === this.selectedId;
            const material = new THREE.LineBasicMaterial({
                color: selected ? 0xffffff : PATH_COLORS[path.kind],
                transparent: true,
                opacity: selected ? 1 : 0.92,
                depthWrite: false,
                toneMapped: false,
            });
            const line = new THREE.Line(geometry, material);
            line.renderOrder = 8;
            line.userData.pathId = path.id;
            this.group.add(line);
        }
    }
}
