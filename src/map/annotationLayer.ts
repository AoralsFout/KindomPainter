import * as THREE from 'three';
import type { WorldAnnotation } from '@/domain/model';
import { uvToWorldPoint } from './mapCoordinates';

export class AnnotationLayer {
    readonly group = new THREE.Group();
    private annotations: readonly WorldAnnotation[] = [];
    private selectedId: string | null = null;
    private disposed = false;

    constructor(private sampleHeight: (u: number, v: number) => number) {
        this.group.renderOrder = 9;
    }

    show(annotations: readonly WorldAnnotation[], selectedId: string | null): void {
        if (this.disposed) return;
        this.annotations = annotations;
        this.selectedId = selectedId;
        this.rebuild();
    }

    reproject(sampleHeight: (u: number, v: number) => number): void { this.sampleHeight = sampleHeight; this.rebuild(); }

    clear(): void {
        this.group.traverse((object) => {
            if (object === this.group) return;
            const renderable = object as THREE.Mesh | THREE.Line | THREE.Sprite;
            const geometry = (renderable as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
            geometry?.dispose();
            const material = renderable.material as THREE.Material | undefined;
            if (material) {
                const map = (material as THREE.SpriteMaterial).map;
                map?.dispose();
                material.dispose();
            }
        });
        this.group.clear();
    }

    dispose(): void { if (!this.disposed) { this.clear(); this.disposed = true; } }

    private surface(point: { u: number; v: number }): THREE.Vector3 {
        const world = uvToWorldPoint(point);
        return new THREE.Vector3(world.x, Math.max(0, this.sampleHeight(point.u, point.v)) + 0.055, world.z);
    }

    private rebuild(): void {
        this.clear();
        for (const annotation of this.annotations) {
            const selected = annotation.id === this.selectedId;
            if (annotation.kind === 'text') this.addText(annotation, selected);
            else this.addArrow(annotation, selected);
        }
    }

    private addText(annotation: Extract<WorldAnnotation, { kind: 'text' }>, selected: boolean): void {
        const canvas = document.createElement('canvas');
        canvas.width = 512; canvas.height = 128;
        const context = canvas.getContext('2d')!;
        context.font = '600 48px sans-serif'; context.textAlign = 'center'; context.textBaseline = 'middle';
        context.lineWidth = 10; context.strokeStyle = 'rgba(20,28,38,.9)'; context.strokeText(annotation.text, 256, 64);
        context.fillStyle = selected ? '#ffffff' : '#ffe7a3'; context.fillText(annotation.text, 256, 64);
        const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, depthTest: true }));
        sprite.position.copy(this.surface(annotation.position)); sprite.position.y += 0.12;
        sprite.scale.set(1.6, 0.4, 1); sprite.renderOrder = 9; sprite.userData.annotationId = annotation.id;
        this.group.add(sprite);
    }

    private addArrow(annotation: Extract<WorldAnnotation, { kind: 'arrow' }>, selected: boolean): void {
        const positions = new Float32Array(annotation.points.length * 3);
        const points = annotation.points.map((point) => this.surface(point));
        points.forEach((point, index) => { positions[index * 3] = point.x; positions[index * 3 + 1] = point.y; positions[index * 3 + 2] = point.z; });
        const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const color = selected ? 0xffffff : 0xef5b47;
        const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color, depthWrite: false, toneMapped: false }));
        line.renderOrder = 9; line.userData.annotationId = annotation.id; this.group.add(line);
        const end = points.at(-1)!; const before = points.at(-2)!;
        const direction = end.clone().sub(before).normalize();
        const head = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.2, 8), new THREE.MeshBasicMaterial({ color, depthWrite: false, toneMapped: false }));
        head.position.copy(end); head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction); head.renderOrder = 9;
        this.group.add(head);
    }
}
