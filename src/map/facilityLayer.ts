import * as THREE from 'three';
import type { Facility } from '@/domain/model';
import { facilityPreset, resolveFacilityAppearance } from '@/domain/facilityAppearance';
import { uvToWorldPoint } from './mapCoordinates';
import { facilityVisualLayout } from './facilityVisual';
import { createVerticalLeaderLine } from './verticalLeader';

type HeightSampler = (u: number, v: number) => number;

function iconTexture(facility: Facility, selected: boolean): THREE.CanvasTexture {
    const appearance = resolveFacilityAppearance(facility);
    const canvas = document.createElement('canvas');
    canvas.width = 128; canvas.height = 128;
    const context = canvas.getContext('2d')!;
    context.beginPath(); context.arc(64, 64, 52, 0, Math.PI * 2);
    context.fillStyle = appearance.color; context.fill();
    context.lineWidth = selected ? 10 : 6;
    context.strokeStyle = selected ? '#ffffff' : 'rgba(255,255,255,.78)'; context.stroke();
    context.font = '700 58px sans-serif'; context.textAlign = 'center'; context.textBaseline = 'middle';
    context.fillStyle = '#ffffff'; context.shadowColor = 'rgba(0,0,0,.45)'; context.shadowBlur = 5;
    context.fillText(facilityPreset(appearance.icon).glyph, 64, 67);
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

function labelTexture(name: string, selected: boolean): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 96;
    const context = canvas.getContext('2d')!;
    context.font = '600 42px sans-serif'; context.textAlign = 'center'; context.textBaseline = 'middle';
    context.lineWidth = 9; context.strokeStyle = 'rgba(18,25,34,.88)'; context.strokeText(name, 256, 48);
    context.fillStyle = selected ? '#ffffff' : '#f8fafc'; context.fillText(name, 256, 48);
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

export function createHorizontalFacilityIcon(texture: THREE.Texture, scale: number): THREE.Mesh {
    const geometry = new THREE.PlaneGeometry(scale, scale);
    geometry.rotateX(-Math.PI / 2);
    return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
        map: texture, transparent: true, depthWrite: false,
        depthTest: true, toneMapped: false, side: THREE.DoubleSide,
    }));
}

export class FacilityLayer {
    readonly group = new THREE.Group();
    private facilities: readonly Facility[] = [];
    private selectedId: string | null = null;
    private disposed = false;

    constructor(private sampleHeight: HeightSampler) { this.group.renderOrder = 9; }

    show(facilities: readonly Facility[], selectedId: string | null = null): void {
        if (this.disposed) return;
        this.facilities = facilities; this.selectedId = selectedId; this.rebuild();
    }

    reproject(sampleHeight: HeightSampler): void { this.sampleHeight = sampleHeight; this.rebuild(); }

    clear(): void {
        this.group.traverse((object) => {
            if (object === this.group) return;
            const renderable = object as THREE.Mesh | THREE.Line | THREE.Sprite;
            if ('geometry' in renderable) renderable.geometry.dispose();
            const material = renderable.material;
            if (!material) return;
            const materials = Array.isArray(material) ? material : [material];
            materials.forEach((item) => {
                if ('map' in item && item.map instanceof THREE.Texture) item.map.dispose();
                item.dispose();
            });
        });
        this.group.clear();
    }

    dispose(): void { if (!this.disposed) { this.clear(); this.disposed = true; } }

    private rebuild(): void {
        this.clear();
        for (const facility of this.facilities) {
            const appearance = resolveFacilityAppearance(facility);
            const selected = facility.id === this.selectedId;
            const world = uvToWorldPoint(facility.position);
            const surfaceY = Math.max(0, this.sampleHeight(facility.position.u, facility.position.v));
            const item = new THREE.Group();
            item.position.set(world.x, surfaceY + 0.006, world.z);
            const layout = facilityVisualLayout(facility.name.length, appearance.size);

            const leader = createVerticalLeaderLine(
                0,
                layout.iconOffsetY,
                appearance.color,
                selected,
            );
            leader.position.copy(item.position);
            leader.renderOrder = 9;
            this.group.add(leader);

            const icon = createHorizontalFacilityIcon(iconTexture(facility, selected), layout.iconScale);
            icon.position.y = layout.iconOffsetY;
            icon.renderOrder = 9;
            icon.userData.facilityId = facility.id;
            item.add(icon);

            const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture(facility.name, selected), transparent: true, depthWrite: false, depthTest: true }));
            label.position.y = layout.labelOffsetY;
            label.scale.set(layout.labelWidth, layout.labelHeight, 1);
            label.renderOrder = 10;
            item.add(label);
            this.group.add(item);
        }
    }
}
