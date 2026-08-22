import * as THREE from 'three';
import {
    createTerritoryPreviewPixelData,
    type TerritoryPreviewPixelInput,
    type TerritoryPreviewSurface,
} from '@/territory/preview';
import { MAP_HEIGHT, MAP_WIDTH } from './constants';

export type TerritoryPreviewTextureInput = TerritoryPreviewPixelInput;

export function createTerritoryPreviewTexture(
    input: TerritoryPreviewTextureInput,
    surface: TerritoryPreviewSurface = 'land',
): THREE.DataTexture {
    const pixels = createTerritoryPreviewPixelData(input, surface);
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

/** 独立拥有预览纹理、材质和水面几何，但不拥有与地形共享的几何。 */
export class TerritoryPreviewLayer {
    readonly group = new THREE.Group();
    readonly material: THREE.MeshBasicMaterial;
    readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
    readonly waterMaterial: THREE.MeshBasicMaterial;
    readonly waterMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
    private landTexture: THREE.DataTexture | null = null;
    private waterTexture: THREE.DataTexture | null = null;
    private disposed = false;

    constructor(terrainGeometry: THREE.PlaneGeometry) {
        const createMaterial = (): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({
            transparent: true,
            depthWrite: false,
            toneMapped: false,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1,
        });
        this.material = createMaterial();
        this.mesh = new THREE.Mesh(terrainGeometry, this.material);
        this.mesh.position.y = 0.002;
        this.mesh.renderOrder = 2;
        this.mesh.visible = false;
        this.waterMaterial = createMaterial();
        const waterGeometry = new THREE.PlaneGeometry(MAP_WIDTH, MAP_HEIGHT, 1, 1);
        waterGeometry.rotateX(-Math.PI / 2);
        this.waterMesh = new THREE.Mesh(waterGeometry, this.waterMaterial);
        this.waterMesh.position.y = 0.002;
        this.waterMesh.renderOrder = 2;
        this.waterMesh.visible = false;
        this.group.add(this.mesh, this.waterMesh);
    }

    get currentTexture(): THREE.DataTexture | null {
        return this.landTexture;
    }

    get currentWaterTexture(): THREE.DataTexture | null {
        return this.waterTexture;
    }

    setGeometry(terrainGeometry: THREE.PlaneGeometry): void {
        if (this.disposed) return;
        this.mesh.geometry = terrainGeometry;
    }

    show(input: TerritoryPreviewTextureInput): void {
        if (this.disposed) return;
        // 两张纹理都成功构造后才替换；非法输入不会破坏当前可见预览。
        const nextLandTexture = createTerritoryPreviewTexture(input, 'land');
        let nextWaterTexture: THREE.DataTexture;
        try {
            nextWaterTexture = createTerritoryPreviewTexture(input, 'water');
        } catch (error) {
            nextLandTexture.dispose();
            throw error;
        }
        const previousLandTexture = this.landTexture;
        const previousWaterTexture = this.waterTexture;
        this.landTexture = nextLandTexture;
        this.waterTexture = nextWaterTexture;
        this.material.map = nextLandTexture;
        this.waterMaterial.map = nextWaterTexture;
        this.material.needsUpdate = true;
        this.waterMaterial.needsUpdate = true;
        this.mesh.visible = nextLandTexture.userData.visibleCellCount > 0;
        this.waterMesh.visible = nextWaterTexture.userData.visibleCellCount > 0;
        previousLandTexture?.dispose();
        previousWaterTexture?.dispose();
    }

    clear(): void {
        if (this.disposed) return;
        const previousLandTexture = this.landTexture;
        const previousWaterTexture = this.waterTexture;
        this.landTexture = null;
        this.waterTexture = null;
        this.material.map = null;
        this.waterMaterial.map = null;
        this.material.needsUpdate = true;
        this.waterMaterial.needsUpdate = true;
        this.mesh.visible = false;
        this.waterMesh.visible = false;
        previousLandTexture?.dispose();
        previousWaterTexture?.dispose();
    }

    dispose(): void {
        if (this.disposed) return;
        this.clear();
        this.disposed = true;
        this.material.dispose();
        this.waterMaterial.dispose();
        this.waterMesh.geometry.dispose();
    }
}
