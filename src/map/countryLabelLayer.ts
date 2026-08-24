import * as THREE from 'three';
import type { Country } from '@/domain/model';
import type { TerritoryOwnershipGrid } from '@/territory/ownershipGrid';
import {
    calculateCountryLabelPlacements,
    filterCountryLabelPlacements,
    type CountryLabelDensity,
} from '@/territory/countryLabelPlacement';
import { uvToWorldPoint } from './mapCoordinates';
import { MAP_HEIGHT, MAP_WIDTH } from './constants';

export interface CountryLabelLayerInput {
    readonly ownership: TerritoryOwnershipGrid;
    readonly countries: readonly Pick<Country, 'id' | 'name' | 'color'>[];
}

type HeightSampler = (u: number, v: number) => number;
const COUNTRY_LABEL_WORLD_HEIGHT = 0.38;
const COUNTRY_LABEL_SURFACE_OFFSET = 0.012;

export class CountryLabelLayer {
    readonly group = new THREE.Group();
    private input: CountryLabelLayerInput | null = null;
    private sampleHeight: HeightSampler;
    private density: CountryLabelDensity = 'standard';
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
            const mesh = child as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
            mesh.material.map?.dispose();
            mesh.material.dispose();
            mesh.geometry.dispose();
            this.group.remove(mesh);
        }
        this.input = null;
    }

    reproject(sampleHeight: HeightSampler): void {
        this.sampleHeight = sampleHeight;
        if (this.input) this.rebuild();
    }

    setDensity(density: CountryLabelDensity): void {
        if (this.disposed || this.density === density) return;
        this.density = density;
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
        const placements = filterCountryLabelPlacements(
            calculateCountryLabelPlacements(input.ownership, input.countries),
            this.density,
        );
        for (const placement of placements) {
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
            const aspect = canvas.width / canvas.height;
            const safeWorldWidth = (placement.bounds.maxU - placement.bounds.minU) * MAP_WIDTH * 0.86;
            const safeWorldHeight = (placement.bounds.maxV - placement.bounds.minV) * MAP_HEIGHT * 0.86;
            const worldHeight = Math.min(COUNTRY_LABEL_WORLD_HEIGHT, safeWorldHeight, safeWorldWidth / aspect);
            const worldWidth = worldHeight * aspect;
            const segmentsWidth = Math.max(1, Math.min(32, Math.ceil(worldWidth / 0.12)));
            const segmentsHeight = Math.max(1, Math.min(16, Math.ceil(worldHeight / 0.12)));
            const geometry = new THREE.PlaneGeometry(
                worldWidth,
                worldHeight,
                segmentsWidth,
                segmentsHeight,
            );
            geometry.rotateX(-Math.PI / 2);
            const world = uvToWorldPoint(placement.point);
            const positions = geometry.attributes.position as THREE.BufferAttribute;
            for (let index = 0; index < positions.count; index++) {
                const u = placement.point.u + positions.getX(index) / MAP_WIDTH;
                const v = placement.point.v - positions.getZ(index) / MAP_HEIGHT;
                positions.setY(index, Math.max(0, this.sampleHeight(u, v)) + COUNTRY_LABEL_SURFACE_OFFSET);
            }
            const material = new THREE.MeshBasicMaterial({
                map: texture,
                transparent: true,
                depthTest: true,
                depthWrite: false,
                toneMapped: false,
                polygonOffset: true,
                polygonOffsetFactor: -4,
                polygonOffsetUnits: -4,
            });
            const mesh = new THREE.Mesh(geometry, material);
            mesh.position.set(world.x, 0, world.z);
            mesh.renderOrder = 8;
            mesh.userData.countryId = placement.countryId;
            this.group.add(mesh);
        }
    }
}
