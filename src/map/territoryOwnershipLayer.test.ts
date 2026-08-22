import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { UNCLAIMED_COUNTRY_ID } from '@/domain/identity';
import {
    TERRITORY_GRID_CELL_COUNT,
} from '@/territory/gridConfig';
import { createTerritoryOwnershipGrid } from '@/territory/ownershipGrid';
import {
    createTerritoryOwnershipTexture,
    TerritoryOwnershipLayer,
} from './territoryOwnershipLayer';

const BIT_LENGTH = Math.ceil(TERRITORY_GRID_CELL_COUNT / 8);

function layerInput(color = '#0072B2') {
    const owners = new Uint32Array(TERRITORY_GRID_CELL_COUNT);
    owners[0] = 1;
    owners[1] = 1;
    const landBits = new Uint8Array(BIT_LENGTH);
    landBits[0] = 1;
    return {
        ownership: createTerritoryOwnershipGrid(
            [UNCLAIMED_COUNTRY_ID, 'country:a'],
            owners,
        ),
        landBits,
        countries: [{ id: 'country:a', color }],
    };
}

describe('territory ownership layer', () => {
    it('configures non-flipped nearest-filtered sRGB textures', () => {
        const texture = createTerritoryOwnershipTexture({
            width: 2,
            height: 1,
            data: Uint8Array.of(0, 114, 178, 116, 0, 0, 0, 0),
            visibleCellCount: 1,
        });

        expect(texture.flipY).toBe(false);
        expect(texture.generateMipmaps).toBe(false);
        expect(texture.magFilter).toBe(THREE.NearestFilter);
        expect(texture.minFilter).toBe(THREE.NearestFilter);
        expect(texture.colorSpace).toBe(THREE.SRGBColorSpace);
        expect(texture.userData.visibleCellCount).toBe(1);
        texture.dispose();
    });

    it('renders land, water, and projected unique borders and owns only its resources', () => {
        const terrainGeometry = new THREE.PlaneGeometry(1, 1, 1, 1);
        const terrainDispose = vi.spyOn(terrainGeometry, 'dispose');
        const layer = new TerritoryOwnershipLayer(terrainGeometry, () => -0.5);
        const waterGeometryDispose = vi.spyOn(layer.waterMesh.geometry, 'dispose');

        layer.show(layerInput());
        expect(layer.landMesh.visible).toBe(true);
        expect(layer.waterMesh.visible).toBe(true);
        expect(layer.boundaryLines.visible).toBe(true);
        expect(layer.landMaterial.map).toBe(layer.currentLandTexture);
        expect(layer.waterMaterial.map).toBe(layer.currentWaterTexture);
        const positions = layer.boundaryLines.geometry.attributes.position as THREE.BufferAttribute;
        expect(positions.count).toBeGreaterThan(0);
        expect(positions.getY(0)).toBeCloseTo(0.008);

        const firstBoundaryGeometry = layer.boundaryLines.geometry;
        const boundaryDispose = vi.spyOn(firstBoundaryGeometry, 'dispose');
        layer.reproject(() => 0.5);
        expect(boundaryDispose).toHaveBeenCalledOnce();
        const reprojected = layer.boundaryLines.geometry.attributes.position as THREE.BufferAttribute;
        expect(reprojected.getY(0)).toBeCloseTo(0.508);

        const landTextureDispose = vi.spyOn(layer.currentLandTexture!, 'dispose');
        const waterTextureDispose = vi.spyOn(layer.currentWaterTexture!, 'dispose');
        layer.clear();
        expect(landTextureDispose).toHaveBeenCalledOnce();
        expect(waterTextureDispose).toHaveBeenCalledOnce();
        expect(layer.landMesh.visible).toBe(false);
        expect(layer.waterMesh.visible).toBe(false);
        expect(layer.boundaryLines.visible).toBe(false);
        expect(terrainDispose).not.toHaveBeenCalled();

        layer.dispose();
        expect(terrainDispose).not.toHaveBeenCalled();
        expect(waterGeometryDispose).toHaveBeenCalledOnce();
        terrainGeometry.dispose();
    });

    it('keeps the current ownership display when replacement input is invalid', () => {
        const terrainGeometry = new THREE.PlaneGeometry(1, 1, 1, 1);
        const layer = new TerritoryOwnershipLayer(terrainGeometry, () => 0);
        layer.show(layerInput());
        const firstLandTexture = layer.currentLandTexture;
        const firstWaterTexture = layer.currentWaterTexture;

        expect(() => layer.show(layerInput('invalid'))).toThrow('颜色无效');
        expect(layer.currentLandTexture).toBe(firstLandTexture);
        expect(layer.currentWaterTexture).toBe(firstWaterTexture);
        expect(layer.boundaryLines.visible).toBe(true);

        layer.dispose();
        terrainGeometry.dispose();
    });
});
