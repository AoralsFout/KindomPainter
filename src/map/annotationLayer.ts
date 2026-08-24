import * as THREE from 'three';
import type { WorldAnnotation } from '@/domain/model';
import { uvToWorldPoint } from './mapCoordinates';
import { createGroundArrowGeometry } from './groundArrowGeometry';
import {
    annotationTextLayout,
    createGroundTextGeometry,
    floatingAnnotationVerticalLayout,
} from './annotationTextVisual';
import { createVerticalLeaderLine } from './verticalLeader';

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
        canvas.height = 128;
        let context = canvas.getContext('2d')!;
        context.font = '600 48px sans-serif';
        canvas.width = Math.max(128, Math.ceil(context.measureText(annotation.text).width + 48));
        context = canvas.getContext('2d')!;
        context.font = '600 48px sans-serif'; context.textAlign = 'center'; context.textBaseline = 'middle';
        context.lineJoin = 'round';
        context.lineWidth = 10; context.strokeStyle = 'rgba(20,28,38,.9)'; context.strokeText(annotation.text, canvas.width / 2, 64);
        context.fillStyle = selected ? '#ffffff' : '#ffe7a3'; context.fillText(annotation.text, canvas.width / 2, 64);
        const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
        const size = annotation.size ?? 1;
        const layout = annotationTextLayout(canvas.width / canvas.height, size);
        if ((annotation.placement ?? 'floating') === 'ground') {
            const geometry = createGroundTextGeometry(annotation.position, layout, this.sampleHeight);
            const material = new THREE.MeshBasicMaterial({
                map: texture, transparent: true, depthWrite: false, depthTest: true,
                toneMapped: false, side: THREE.DoubleSide,
                polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
            });
            const mesh = new THREE.Mesh(geometry, material);
            const world = uvToWorldPoint(annotation.position);
            mesh.position.set(world.x, 0, world.z);
            mesh.renderOrder = 9; mesh.userData.annotationId = annotation.id;
            this.group.add(mesh);
            return;
        }
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, depthTest: true }));
        const surfaceY = Math.max(0, this.sampleHeight(annotation.position.u, annotation.position.v));
        const vertical = floatingAnnotationVerticalLayout(surfaceY, layout, size);
        const world = uvToWorldPoint(annotation.position);
        sprite.position.set(world.x, vertical.labelCenterY, world.z);
        sprite.scale.set(layout.worldWidth, layout.worldHeight, 1); sprite.renderOrder = 9; sprite.userData.annotationId = annotation.id;
        const leader = createVerticalLeaderLine(
            vertical.leaderStartY,
            vertical.leaderEndY,
            '#ffe7a3',
            selected,
        );
        leader.position.set(world.x, 0, world.z);
        leader.renderOrder = 8;
        this.group.add(leader);
        this.group.add(sprite);
    }

    private addArrow(annotation: Extract<WorldAnnotation, { kind: 'arrow' }>, selected: boolean): void {
        const data = createGroundArrowGeometry(annotation.points[0]!, annotation.points.at(-1)!, this.sampleHeight);
        if (!data) return;
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
        geometry.setIndex(data.indices);
        geometry.computeVertexNormals();
        const color = selected ? 0xffffff : 0xef5b47;
        const arrow = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
        arrow.renderOrder = 9; arrow.userData.annotationId = annotation.id; this.group.add(arrow);
    }
}
