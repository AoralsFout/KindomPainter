import * as THREE from 'three';
import {
    createTerritoryPreviewPixelData,
    type TerritoryPreviewPixelInput,
} from '@/territory/preview';

export type TerritoryPreviewTextureInput = TerritoryPreviewPixelInput;

export function createTerritoryPreviewTexture(
    input: TerritoryPreviewTextureInput,
): THREE.DataTexture {
    const pixels = createTerritoryPreviewPixelData(input);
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
    texture.needsUpdate = true;
    return texture;
}

/** 独立拥有预览纹理和材质，但不拥有与地形共享的几何。 */
export class TerritoryPreviewLayer {
    readonly material: THREE.MeshBasicMaterial;
    readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
    private texture: THREE.DataTexture | null = null;
    private disposed = false;

    constructor(terrainGeometry: THREE.PlaneGeometry) {
        this.material = new THREE.MeshBasicMaterial({
            transparent: true,
            depthWrite: false,
            toneMapped: false,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1,
        });
        this.mesh = new THREE.Mesh(terrainGeometry, this.material);
        this.mesh.position.y = 0.002;
        this.mesh.renderOrder = 2;
        this.mesh.visible = false;
    }

    get currentTexture(): THREE.DataTexture | null {
        return this.texture;
    }

    setGeometry(terrainGeometry: THREE.PlaneGeometry): void {
        if (this.disposed) return;
        this.mesh.geometry = terrainGeometry;
    }

    show(input: TerritoryPreviewTextureInput): void {
        if (this.disposed) return;
        // 先成功构造新纹理再替换；非法输入不会破坏当前可见预览。
        const nextTexture = createTerritoryPreviewTexture(input);
        const previousTexture = this.texture;
        this.texture = nextTexture;
        this.material.map = nextTexture;
        this.material.needsUpdate = true;
        this.mesh.visible = true;
        previousTexture?.dispose();
    }

    clear(): void {
        if (this.disposed) return;
        const previousTexture = this.texture;
        this.texture = null;
        this.material.map = null;
        this.material.needsUpdate = true;
        this.mesh.visible = false;
        previousTexture?.dispose();
    }

    dispose(): void {
        if (this.disposed) return;
        this.clear();
        this.disposed = true;
        this.material.dispose();
    }
}
