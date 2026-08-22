import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
    TERRITORY_GRID_CELL_COUNT,
    TERRITORY_GRID_HEIGHT,
    TERRITORY_GRID_WIDTH,
} from '@/territory/gridConfig';
import {
    createTerritoryPreviewTexture,
    TerritoryPreviewLayer,
} from './territoryPreviewLayer';
import {
    createTerritoryPreviewPixelData,
    normalizeTerritoryPreviewColor,
} from '@/territory/preview';
import { MAP_HEIGHT, MAP_WIDTH } from './constants';
import { worldPointToUv } from './mapCoordinates';

const BIT_LENGTH = TERRITORY_GRID_CELL_COUNT / 8;

function bitsWith(cellIndices: readonly number[]): Uint8Array {
    const bits = new Uint8Array(BIT_LENGTH);
    for (const cellIndex of cellIndices) {
        bits[cellIndex >>> 3] = bits[cellIndex >>> 3]! | (1 << (cellIndex & 7));
    }
    return bits;
}

function previewInput(color = '#0072B2') {
    return {
        candidateBits: bitsWith([0, 1]),
        landBits: bitsWith([0]),
        color,
    };
}

describe('territory preview texture', () => {
    it('splits candidate land and water into complementary surface textures', () => {
        const topRight = TERRITORY_GRID_CELL_COUNT - 1;
        const input = {
            candidateBits: bitsWith([0, 1, topRight]),
            landBits: bitsWith([0, topRight]),
            color: ' #0072b2 ',
            alpha: 201,
        };
        const landPixels = createTerritoryPreviewPixelData(input, 'land');
        const waterPixels = createTerritoryPreviewPixelData(input, 'water');

        expect(landPixels.width).toBe(TERRITORY_GRID_WIDTH);
        expect(landPixels.height).toBe(TERRITORY_GRID_HEIGHT);
        expect(landPixels.visibleCellCount).toBe(2);
        expect(waterPixels.visibleCellCount).toBe(1);
        // 数据首像素是逻辑左下角，末像素是逻辑右上角。
        expect(Array.from(landPixels.data.slice(0, 4))).toEqual([0, 114, 178, 201]);
        expect(Array.from(landPixels.data.slice(4, 8))).toEqual([0, 0, 0, 0]);
        expect(Array.from(landPixels.data.slice(-4))).toEqual([0, 114, 178, 201]);
        expect(Array.from(waterPixels.data.slice(0, 4))).toEqual([0, 0, 0, 0]);
        expect(Array.from(waterPixels.data.slice(4, 8))).toEqual([0, 114, 178, 201]);
        expect(Array.from(waterPixels.data.slice(-4))).toEqual([0, 0, 0, 0]);
    });

    it('configures a non-flipped nearest-filtered sRGB data texture', () => {
        const texture = createTerritoryPreviewTexture(previewInput());

        expect(texture.image.width).toBe(TERRITORY_GRID_WIDTH);
        expect(texture.image.height).toBe(TERRITORY_GRID_HEIGHT);
        expect(texture.flipY).toBe(false);
        expect(texture.generateMipmaps).toBe(false);
        expect(texture.magFilter).toBe(THREE.NearestFilter);
        expect(texture.minFilter).toBe(THREE.NearestFilter);
        expect(texture.colorSpace).toBe(THREE.SRGBColorSpace);
        expect(texture.userData.visibleCellCount).toBe(1);
        texture.dispose();
    });

    it('rejects malformed colors, alpha values, and non-fixed bitmaps', () => {
        expect(normalizeTerritoryPreviewColor(' #56B4E9 ')).toBe('#56B4E9');
        expect(() => createTerritoryPreviewPixelData({
            ...previewInput('blue'),
        })).toThrow('领土预览颜色无效');
        expect(() => createTerritoryPreviewPixelData({
            ...previewInput(),
            alpha: 1.5,
        })).toThrow('透明度');
        expect(() => createTerritoryPreviewPixelData({
            ...previewInput(),
            candidateBits: new Uint8Array(1),
        })).toThrow('固定领土格网');
    });
});

describe('territory preview layer lifecycle', () => {
    it('shares the terrain UV convention from logical bottom-left to top-right', () => {
        const geometry = new THREE.PlaneGeometry(MAP_WIDTH, MAP_HEIGHT, 1, 1);
        geometry.rotateX(-Math.PI / 2);
        const positions = geometry.attributes.position as THREE.BufferAttribute;
        const uvs = geometry.attributes.uv as THREE.BufferAttribute;

        for (let index = 0; index < positions.count; index++) {
            const expected = worldPointToUv({
                x: positions.getX(index),
                z: positions.getZ(index),
            });
            expect(uvs.getX(index)).toBeCloseTo(expected.u);
            expect(uvs.getY(index)).toBeCloseTo(expected.v);
        }
        geometry.dispose();
    });

    it('places the water candidate on a flat map-sized plane above sea level', () => {
        const terrainGeometry = new THREE.PlaneGeometry(1, 1, 1, 1);
        const layer = new TerritoryPreviewLayer(terrainGeometry);
        const positions = layer.waterMesh.geometry.attributes.position as THREE.BufferAttribute;
        const uvs = layer.waterMesh.geometry.attributes.uv as THREE.BufferAttribute;

        expect(layer.waterMesh.position.y).toBeGreaterThan(0.0001);
        for (let index = 0; index < positions.count; index++) {
            expect(positions.getY(index)).toBeCloseTo(0);
            const expected = worldPointToUv({
                x: positions.getX(index),
                z: positions.getZ(index),
            });
            expect(uvs.getX(index)).toBeCloseTo(expected.u);
            expect(uvs.getY(index)).toBeCloseTo(expected.v);
        }

        layer.dispose();
        terrainGeometry.dispose();
    });

    it('replaces and clears owned textures without disposing shared terrain geometry', () => {
        const geometry = new THREE.PlaneGeometry(1, 1, 1, 1);
        const geometryDispose = vi.spyOn(geometry, 'dispose');
        const layer = new TerritoryPreviewLayer(geometry);
        const waterGeometryDispose = vi.spyOn(layer.waterMesh.geometry, 'dispose');

        layer.show(previewInput());
        const firstTexture = layer.currentTexture!;
        const firstWaterTexture = layer.currentWaterTexture!;
        const firstDispose = vi.spyOn(firstTexture, 'dispose');
        const firstWaterDispose = vi.spyOn(firstWaterTexture, 'dispose');
        expect(layer.mesh.visible).toBe(true);
        expect(layer.waterMesh.visible).toBe(true);
        expect(layer.material.map).toBe(firstTexture);
        expect(layer.waterMaterial.map).toBe(firstWaterTexture);

        layer.show(previewInput('#D55E00'));
        const secondTexture = layer.currentTexture!;
        const secondWaterTexture = layer.currentWaterTexture!;
        const secondDispose = vi.spyOn(secondTexture, 'dispose');
        const secondWaterDispose = vi.spyOn(secondWaterTexture, 'dispose');
        expect(firstDispose).toHaveBeenCalledOnce();
        expect(firstWaterDispose).toHaveBeenCalledOnce();
        expect(secondTexture).not.toBe(firstTexture);
        expect(secondWaterTexture).not.toBe(firstWaterTexture);

        layer.clear();
        expect(secondDispose).toHaveBeenCalledOnce();
        expect(secondWaterDispose).toHaveBeenCalledOnce();
        expect(layer.currentTexture).toBeNull();
        expect(layer.currentWaterTexture).toBeNull();
        expect(layer.material.map).toBeNull();
        expect(layer.waterMaterial.map).toBeNull();
        expect(layer.mesh.visible).toBe(false);
        expect(layer.waterMesh.visible).toBe(false);
        expect(geometryDispose).not.toHaveBeenCalled();
        expect(waterGeometryDispose).not.toHaveBeenCalled();

        layer.dispose();
        expect(geometryDispose).not.toHaveBeenCalled();
        expect(waterGeometryDispose).toHaveBeenCalledOnce();
        geometry.dispose();
    });

    it('keeps the current preview when replacement input is invalid', () => {
        const geometry = new THREE.PlaneGeometry(1, 1, 1, 1);
        const layer = new TerritoryPreviewLayer(geometry);
        layer.show(previewInput());
        const firstTexture = layer.currentTexture;
        const firstWaterTexture = layer.currentWaterTexture;

        expect(() => layer.show(previewInput('invalid'))).toThrow('颜色无效');
        expect(layer.currentTexture).toBe(firstTexture);
        expect(layer.currentWaterTexture).toBe(firstWaterTexture);
        expect(layer.mesh.visible).toBe(true);
        expect(layer.waterMesh.visible).toBe(true);

        layer.dispose();
        geometry.dispose();
    });
});
