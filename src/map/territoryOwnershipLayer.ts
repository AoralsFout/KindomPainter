import * as THREE from 'three';
import type { Country } from '@/domain/model';
import type { TerritoryOwnershipGrid } from '@/territory/ownershipGrid';
import {
    createTerritoryOwnershipRenderData,
    type TerritoryOwnershipPixelData,
} from '@/territory/ownershipRender';
import { MAP_HEIGHT, MAP_WIDTH } from './constants';
import { uvToWorldPoint } from './mapCoordinates';

export interface TerritoryOwnershipLayerInput {
    readonly ownership: TerritoryOwnershipGrid;
    readonly landBits: Uint8Array;
    readonly countries: readonly Pick<Country, 'id' | 'color'>[];
}

export type TerritoryOwnershipHeightSampler = (u: number, v: number) => number;

export function createTerritoryOwnershipTexture(
    pixels: TerritoryOwnershipPixelData,
): THREE.DataTexture {
    const texture = new THREE.DataTexture(
        pixels.data,
        pixels.width,
        pixels.height,
        THREE.RGBAFormat,
        THREE.UnsignedByteType,
    );
    texture.flipY = false;
    texture.generateMipmaps = false;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.userData.visibleCellCount = pixels.visibleCellCount;
    texture.needsUpdate = true;
    return texture;
}

/** 当前年份的已确认领土层；共享地形几何，但独立拥有纹理、水面与边界资源。 */
export class TerritoryOwnershipLayer {
    readonly group = new THREE.Group();
    readonly landMaterial: THREE.MeshBasicMaterial;
    readonly landMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
    readonly waterMaterial: THREE.MeshBasicMaterial;
    readonly waterMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
    readonly boundaryMaterial = new THREE.LineBasicMaterial({
        color: '#17212B',
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
        toneMapped: false,
    });
    readonly boundaryLines: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
    private landTexture: THREE.DataTexture | null = null;
    private waterTexture: THREE.DataTexture | null = null;
    private boundaryUvSegments: Float32Array<ArrayBufferLike> = new Float32Array(0);
    private sampleHeight: TerritoryOwnershipHeightSampler;
    private disposed = false;

    constructor(
        terrainGeometry: THREE.PlaneGeometry,
        sampleHeight: TerritoryOwnershipHeightSampler,
    ) {
        this.sampleHeight = sampleHeight;
        const createFillMaterial = (): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({
            transparent: true,
            depthWrite: false,
            toneMapped: false,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1,
        });
        this.landMaterial = createFillMaterial();
        this.landMesh = new THREE.Mesh(terrainGeometry, this.landMaterial);
        this.landMesh.position.y = 0.001;
        this.landMesh.renderOrder = 2;
        this.landMesh.visible = false;

        this.waterMaterial = createFillMaterial();
        const waterGeometry = new THREE.PlaneGeometry(MAP_WIDTH, MAP_HEIGHT, 1, 1);
        waterGeometry.rotateX(-Math.PI / 2);
        this.waterMesh = new THREE.Mesh(waterGeometry, this.waterMaterial);
        this.waterMesh.position.y = 0.001;
        this.waterMesh.renderOrder = 2;
        this.waterMesh.visible = false;

        this.boundaryLines = new THREE.LineSegments(
            new THREE.BufferGeometry(),
            this.boundaryMaterial,
        );
        this.boundaryLines.renderOrder = 3;
        this.boundaryLines.visible = false;
        this.group.add(this.landMesh, this.waterMesh, this.boundaryLines);
    }

    get currentLandTexture(): THREE.DataTexture | null {
        return this.landTexture;
    }

    get currentWaterTexture(): THREE.DataTexture | null {
        return this.waterTexture;
    }

    setGeometry(terrainGeometry: THREE.PlaneGeometry): void {
        if (!this.disposed) this.landMesh.geometry = terrainGeometry;
    }

    show(input: TerritoryOwnershipLayerInput): void {
        if (this.disposed) return;
        const colorsById = new Map(input.countries.map((country) => [country.id, country.color]));
        const renderData = createTerritoryOwnershipRenderData({
            width: input.ownership.width,
            height: input.ownership.height,
            ownerIds: input.ownership.ownerIds,
            ownerIndexByCell: input.ownership.ownerIndexByCell,
            landBits: input.landBits,
            ownerColors: input.ownership.ownerIds.map((ownerId, ownerIndex) => (
                ownerIndex === 0 ? null : (colorsById.get(ownerId) ?? null)
            )),
        });
        const nextLandTexture = createTerritoryOwnershipTexture(renderData.land);
        let nextWaterTexture: THREE.DataTexture | null = null;
        let nextBoundaryGeometry: THREE.BufferGeometry | null = null;
        try {
            nextWaterTexture = createTerritoryOwnershipTexture(renderData.water);
            nextBoundaryGeometry = this.createBoundaryGeometry(renderData.boundaryUvSegments);
        } catch (error) {
            nextLandTexture.dispose();
            nextWaterTexture?.dispose();
            nextBoundaryGeometry?.dispose();
            throw error;
        }

        const previousLandTexture = this.landTexture;
        const previousWaterTexture = this.waterTexture;
        const previousBoundaryGeometry = this.boundaryLines.geometry;
        this.landTexture = nextLandTexture;
        this.waterTexture = nextWaterTexture;
        this.boundaryUvSegments = renderData.boundaryUvSegments;
        this.landMaterial.map = nextLandTexture;
        this.waterMaterial.map = nextWaterTexture;
        this.landMaterial.needsUpdate = true;
        this.waterMaterial.needsUpdate = true;
        this.landMesh.visible = renderData.land.visibleCellCount > 0;
        this.waterMesh.visible = renderData.water.visibleCellCount > 0;
        this.boundaryLines.geometry = nextBoundaryGeometry;
        this.boundaryLines.visible = renderData.boundarySegmentCount > 0;
        previousLandTexture?.dispose();
        previousWaterTexture?.dispose();
        previousBoundaryGeometry.dispose();
    }

    reproject(sampleHeight: TerritoryOwnershipHeightSampler): void {
        if (this.disposed) return;
        this.sampleHeight = sampleHeight;
        const next = this.createBoundaryGeometry(this.boundaryUvSegments);
        const previous = this.boundaryLines.geometry;
        this.boundaryLines.geometry = next;
        previous.dispose();
    }

    clear(): void {
        if (this.disposed) return;
        const previousLandTexture = this.landTexture;
        const previousWaterTexture = this.waterTexture;
        const previousBoundaryGeometry = this.boundaryLines.geometry;
        this.landTexture = null;
        this.waterTexture = null;
        this.boundaryUvSegments = new Float32Array(0);
        this.landMaterial.map = null;
        this.waterMaterial.map = null;
        this.landMaterial.needsUpdate = true;
        this.waterMaterial.needsUpdate = true;
        this.landMesh.visible = false;
        this.waterMesh.visible = false;
        this.boundaryLines.geometry = new THREE.BufferGeometry();
        this.boundaryLines.visible = false;
        previousLandTexture?.dispose();
        previousWaterTexture?.dispose();
        previousBoundaryGeometry.dispose();
    }

    dispose(): void {
        if (this.disposed) return;
        this.clear();
        this.disposed = true;
        this.landMaterial.dispose();
        this.waterMaterial.dispose();
        this.waterMesh.geometry.dispose();
        this.boundaryLines.geometry.dispose();
        this.boundaryMaterial.dispose();
    }

    private createBoundaryGeometry(uvSegments: Float32Array): THREE.BufferGeometry {
        const positions = new Float32Array((uvSegments.length / 2) * 3);
        for (let uvOffset = 0, positionOffset = 0;
            uvOffset < uvSegments.length;
            uvOffset += 2, positionOffset += 3) {
            const u = uvSegments[uvOffset]!;
            const v = uvSegments[uvOffset + 1]!;
            const world = uvToWorldPoint({ u, v });
            positions[positionOffset] = world.x;
            positions[positionOffset + 1] = Math.max(0, this.sampleHeight(u, v)) + 0.008;
            positions[positionOffset + 2] = world.z;
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        return geometry;
    }
}
