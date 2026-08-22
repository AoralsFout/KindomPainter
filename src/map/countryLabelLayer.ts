import * as THREE from 'three';
import type { Country } from '@/domain/model';
import type { TerritoryOwnershipGrid } from '@/territory/ownershipGrid';
import { calculateCountryLabelPlacements } from '@/territory/countryLabelPlacement';
import { uvToWorldPoint } from './mapCoordinates';

export interface CountryLabelLayerInput {
    readonly ownership: TerritoryOwnershipGrid;
    readonly countries: readonly Pick<Country, 'id' | 'name' | 'color'>[];
}

type HeightSampler = (u: number, v: number) => number;
const COUNTRY_LABEL_WORLD_HEIGHT = 0.5;

export class CountryLabelLayer {
    readonly group = new THREE.Group();
    private input: CountryLabelLayerInput | null = null;
    private sampleHeight: HeightSampler;
    private disposed = false;

    constructor(sampleHeight: HeightSampler) {
        this.sampleHeight = sampleHeight;
        this.group.renderOrder = 8;
    }

    show(input: CountryLabelLayerInput): void {
        if (this.disposed) return;
        this.input = input;
        this.rebuild();
    }

    clear(): void {
        for (const child of [...this.group.children]) {
            const sprite = child as THREE.Sprite;
            sprite.material.map?.dispose();
            sprite.material.dispose();
            this.group.remove(sprite);
        }
        this.input = null;
    }

    reproject(sampleHeight: HeightSampler): void {
        this.sampleHeight = sampleHeight;
        if (this.input) this.rebuild();
    }

    dispose(): void {
        if (this.disposed) return;
        this.clear();
        this.disposed = true;
    }

    private rebuild(): void {
        const input = this.input;
        if (!input) return;
        this.clear();
        this.input = input;
        for (const placement of calculateCountryLabelPlacements(input.ownership, input.countries)) {
            const canvas = document.createElement('canvas');
            const context = canvas.getContext('2d')!;
            context.font = '700 42px sans-serif';
            const width = Math.ceil(context.measureText(placement.name).width + 36);
            canvas.width = Math.max(96, width);
            canvas.height = 64;
            context.font = '700 42px sans-serif';
            context.textAlign = 'center';
            context.textBaseline = 'middle';
            context.lineJoin = 'round';
            context.lineWidth = 10;
            context.strokeStyle = 'rgba(255,255,255,.92)';
            context.strokeText(placement.name, canvas.width / 2, canvas.height / 2);
            context.lineWidth = 3;
            context.strokeStyle = 'rgba(15,23,42,.9)';
            context.strokeText(placement.name, canvas.width / 2, canvas.height / 2);
            context.fillStyle = placement.color;
            context.fillText(placement.name, canvas.width / 2, canvas.height / 2);
            const texture = new THREE.CanvasTexture(canvas);
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.minFilter = THREE.LinearFilter;
            const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
            const sprite = new THREE.Sprite(material);
            const world = uvToWorldPoint(placement.point);
            sprite.position.set(world.x, Math.max(0, this.sampleHeight(placement.point.u, placement.point.v)) + 0.22, world.z);
            sprite.scale.set(
                COUNTRY_LABEL_WORLD_HEIGHT * canvas.width / canvas.height,
                COUNTRY_LABEL_WORLD_HEIGHT,
                1,
            );
            sprite.renderOrder = 8;
            sprite.userData.countryId = placement.countryId;
            this.group.add(sprite);
        }
    }
}
