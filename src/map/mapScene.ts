import * as THREE from 'three';
import type { NormalizedPoint } from '@/domain/model';
import type { TerrainConfig } from '@/domain/terrain';
import type { TerrainMeshResolution } from '@/terrain/quality';
import { MapCameraController } from './cameraController';
import {
    FOG_FAR,
    FOG_NEAR,
    SEA_HALF_SIZE,
    SKY_HORIZON,
    SKY_TOP,
} from './constants';
import { MapInputController } from './inputController';
import { terrainPickMarkerPosition } from './terrainPickDebug';
import {
    TerritoryPreviewLayer,
    type TerritoryPreviewTextureInput,
} from './territoryPreviewLayer';
import {
    TerritoryOwnershipLayer,
    type TerritoryOwnershipLayerInput,
} from './territoryOwnershipLayer';
import { createTerrainGeometry, createTerrainWorldHeightSampler } from './terrainSurface';
import { TerritoryStrokeLayer } from './territoryStrokeLayer';
import { clientToNdc, pickTerrainPoint, type TerrainPickResult } from './terrainPicker';
import { CountryLabelLayer, type CountryLabelLayerInput } from './countryLabelLayer';
import { FacilityLayer } from './facilityLayer';
import type { Facility } from '@/domain/model';
import type { WorldPath } from '@/domain/model';
import { WorldPathLayer } from './worldPathLayer';
import { AnnotationLayer } from './annotationLayer';
import type { WorldAnnotation } from '@/domain/model';
import { validateMapExportOptions, type MapExportOptions } from './mapExport';
import { raycastRenderedContent, type RenderedContentPick } from './contentRaycast';
import {
    copyMapLayerVisibility,
    type MapLayerVisibility,
} from './mapDisplay';
import type { CountryLabelDensity } from '@/territory/countryLabelPlacement';
import { FrameRateWindow } from '@/performance/frameRate';

function createSkyGradient(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 2;
    canvas.height = 256;
    const context = canvas.getContext('2d');
    if (context) {
        const gradient = context.createLinearGradient(0, 0, 0, canvas.height);
        gradient.addColorStop(0, SKY_TOP);
        gradient.addColorStop(1, SKY_HORIZON);
        context.fillStyle = gradient;
        context.fillRect(0, 0, canvas.width, canvas.height);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

export class MapScene {
    private readonly renderer: THREE.WebGLRenderer;
    private readonly scene = new THREE.Scene();
    private readonly camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
    private readonly cameraController: MapCameraController;
    private readonly inputController: MapInputController;
    private readonly terrainMaterial: THREE.MeshStandardMaterial;
    private readonly terrain: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
    private readonly territoryOwnershipLayer: TerritoryOwnershipLayer;
    private readonly territoryPreviewLayer: TerritoryPreviewLayer;
    private readonly territoryStrokeLayer: TerritoryStrokeLayer;
    private readonly countryLabelLayer: CountryLabelLayer;
    private readonly facilityLayer: FacilityLayer;
    private readonly worldPathLayer: WorldPathLayer;
    private readonly annotationLayer: AnnotationLayer;
    private readonly waterGeometry: THREE.PlaneGeometry;
    private readonly waterMaterial: THREE.MeshStandardMaterial;
    private readonly water: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
    private readonly skyTexture: THREE.CanvasTexture;
    private readonly resizeObserver: ResizeObserver;
    private terrainPickMarkerGeometry: THREE.SphereGeometry | null = null;
    private terrainPickMarkerMaterial: THREE.MeshBasicMaterial | null = null;
    private terrainPickMarker: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial> | null = null;
    private terrainWorldHeight: (u: number, v: number) => number;
    private terrainPickDebugEnabled = false;
    private layerVisibility = copyMapLayerVisibility();
    private readonly frameRateWindow = new FrameRateWindow();
    private disposed = false;

    constructor(
        private readonly container: HTMLElement,
        private readonly canvas: HTMLCanvasElement,
        terrainConfig: TerrainConfig,
        terrainResolution: TerrainMeshResolution,
        terrainPickDebugAvailable = false,
    ) {
        this.terrainWorldHeight = createTerrainWorldHeightSampler(terrainConfig);
        this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

        this.skyTexture = createSkyGradient();
        this.scene.background = this.skyTexture;
        this.scene.fog = new THREE.Fog(new THREE.Color(SKY_HORIZON), FOG_NEAR, FOG_FAR);

        this.scene.add(new THREE.AmbientLight(0xffffff, 0.55));
        const sun = new THREE.DirectionalLight(0xffffff, 1.3);
        sun.position.set(6, 12, 4);
        this.scene.add(sun);

        this.terrainMaterial = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 1,
            metalness: 0,
        });
        this.terrain = new THREE.Mesh(
            createTerrainGeometry(terrainConfig, terrainResolution),
            this.terrainMaterial,
        );
        this.scene.add(this.terrain);
        this.territoryOwnershipLayer = new TerritoryOwnershipLayer(
            this.terrain.geometry,
            this.terrainWorldHeight,
        );
        this.scene.add(this.territoryOwnershipLayer.group);
        this.territoryPreviewLayer = new TerritoryPreviewLayer(this.terrain.geometry);
        this.scene.add(this.territoryPreviewLayer.group);
        this.territoryStrokeLayer = new TerritoryStrokeLayer(this.terrainWorldHeight);
        this.scene.add(this.territoryStrokeLayer.line);
        this.countryLabelLayer = new CountryLabelLayer(this.terrainWorldHeight);
        this.scene.add(this.countryLabelLayer.group);
        this.facilityLayer = new FacilityLayer(this.terrainWorldHeight);
        this.scene.add(this.facilityLayer.group);
        this.worldPathLayer = new WorldPathLayer(this.terrainWorldHeight);
        this.scene.add(this.worldPathLayer.group);
        this.annotationLayer = new AnnotationLayer(this.terrainWorldHeight);
        this.scene.add(this.annotationLayer.group);

        if (terrainPickDebugAvailable) {
            this.terrainPickMarkerGeometry = new THREE.SphereGeometry(0.035, 12, 8);
            this.terrainPickMarkerMaterial = new THREE.MeshBasicMaterial({
                color: 0xff3f81,
                depthTest: false,
                depthWrite: false,
            });
            this.terrainPickMarker = new THREE.Mesh(
                this.terrainPickMarkerGeometry,
                this.terrainPickMarkerMaterial,
            );
            this.terrainPickMarker.visible = false;
            this.terrainPickMarker.renderOrder = 10;
            this.scene.add(this.terrainPickMarker);
        }

        this.waterGeometry = new THREE.PlaneGeometry(SEA_HALF_SIZE * 2, SEA_HALF_SIZE * 2);
        this.waterGeometry.rotateX(-Math.PI / 2);
        this.waterMaterial = new THREE.MeshStandardMaterial({
            color: 0x2a6fa8,
            transparent: true,
            opacity: 0.6,
            roughness: 0.15,
            metalness: 0.05,
            depthWrite: false,
        });
        this.water = new THREE.Mesh(this.waterGeometry, this.waterMaterial);
        this.water.position.y = 0.0001;
        this.water.renderOrder = 1;
        this.scene.add(this.water);

        this.cameraController = new MapCameraController(this.camera);
        this.inputController = new MapInputController(canvas, this.cameraController);
        this.resizeObserver = new ResizeObserver(this.resize);
        this.resizeObserver.observe(container);
        this.resize();
        this.renderer.setAnimationLoop(this.render);
    }

    rebuildTerrain(
        terrainConfig: TerrainConfig,
        terrainResolution: TerrainMeshResolution,
    ): void {
        if (this.disposed) return;
        const previousGeometry = this.terrain.geometry;
        this.terrain.geometry = createTerrainGeometry(terrainConfig, terrainResolution);
        this.territoryOwnershipLayer.setGeometry(this.terrain.geometry);
        this.territoryPreviewLayer.setGeometry(this.terrain.geometry);
        this.terrainWorldHeight = createTerrainWorldHeightSampler(terrainConfig);
        this.territoryOwnershipLayer.reproject(this.terrainWorldHeight);
        this.territoryStrokeLayer.reproject(this.terrainWorldHeight);
        this.countryLabelLayer.reproject(this.terrainWorldHeight);
        this.facilityLayer.reproject(this.terrainWorldHeight);
        this.worldPathLayer.reproject(this.terrainWorldHeight);
        this.annotationLayer.reproject(this.terrainWorldHeight);
        this.clearTerrainPickDebug();
        previousGeometry.dispose();
    }

    setTerritoryPreview(input: TerritoryPreviewTextureInput | null): void {
        if (this.disposed) return;
        if (input) this.territoryPreviewLayer.show(input);
        else this.territoryPreviewLayer.clear();
    }

    setTerritoryOwnership(input: (TerritoryOwnershipLayerInput & CountryLabelLayerInput) | null): void {
        if (this.disposed) return;
        if (input) {
            this.territoryOwnershipLayer.show(input);
            this.countryLabelLayer.show(input);
        } else {
            this.territoryOwnershipLayer.clear();
            this.countryLabelLayer.clear();
        }
        this.applyLayerVisibility();
    }

    setPanEnabled(enabled: boolean): void {
        if (this.disposed) return;
        this.inputController.setPanEnabled(enabled);
    }

    setFacilities(facilities: readonly Facility[], selectedId: string | null): void {
        if (this.disposed) return;
        this.facilityLayer.show(facilities, selectedId);
        this.applyLayerVisibility();
    }

    setWorldPaths(paths: readonly WorldPath[], selectedId: string | null): void {
        if (this.disposed) return;
        this.worldPathLayer.show(paths, selectedId);
        this.applyLayerVisibility();
    }

    setAnnotations(annotations: readonly WorldAnnotation[], selectedId: string | null): void {
        if (this.disposed) return;
        this.annotationLayer.show(annotations, selectedId);
        this.applyLayerVisibility();
    }

    setLayerVisibility(visibility: MapLayerVisibility): void {
        if (this.disposed) return;
        this.layerVisibility = copyMapLayerVisibility(visibility);
        this.applyLayerVisibility();
    }

    setCountryLabelDensity(density: CountryLabelDensity): void {
        if (this.disposed) return;
        this.countryLabelLayer.setDensity(density);
    }

    setTerritoryStroke(points: readonly NormalizedPoint[], color: string): void {
        if (this.disposed) return;
        if (points.length > 0) this.territoryStrokeLayer.show(points, color);
        else this.territoryStrokeLayer.clear();
    }

    /**
     * 从客户端像素坐标拾取真实地形表面，返回世界坐标与逻辑 (u, v)。
     * 命中的是确定性高度函数定义的表面而非 y=0 平面；地图之外的射线返回 null。
     */
    pickTerrain(clientX: number, clientY: number): TerrainPickResult | null {
        if (this.disposed) return null;
        const ndc = clientToNdc(clientX, clientY, this.container.getBoundingClientRect());
        this.camera.updateMatrixWorld();
        return pickTerrainPoint(this.camera, this.terrainWorldHeight, ndc.x, ndc.y);
    }

    pickRenderedContent(
        clientX: number,
        clientY: number,
        terrainPick: TerrainPickResult,
    ): RenderedContentPick | null {
        if (this.disposed) return null;
        return raycastRenderedContent({
            camera: this.camera,
            viewport: this.container.getBoundingClientRect(),
            clientX,
            clientY,
            terrainPick,
            facilityRoot: this.facilityLayer.group,
            annotationRoot: this.annotationLayer.group,
            pathRoot: this.worldPathLayer.group,
        });
    }

    setTerrainPickDebugEnabled(enabled: boolean): void {
        if (this.disposed) return;
        this.terrainPickDebugEnabled = enabled && this.terrainPickMarker !== null;
        if (!enabled) this.clearTerrainPickDebug();
    }

    updateTerrainPickDebug(clientX: number, clientY: number): TerrainPickResult | null {
        if (this.disposed || !this.terrainPickDebugEnabled) return null;
        const pick = this.pickTerrain(clientX, clientY);
        if (!pick) {
            this.clearTerrainPickDebug();
            return null;
        }
        const marker = terrainPickMarkerPosition(pick);
        this.terrainPickMarker?.position.set(marker.x, marker.y, marker.z);
        if (this.terrainPickMarker) this.terrainPickMarker.visible = true;
        return pick;
    }

    clearTerrainPickDebug(): void {
        if (this.terrainPickMarker) this.terrainPickMarker.visible = false;
    }

    async exportPng(rawOptions: MapExportOptions): Promise<Blob> {
        if (this.disposed) throw new Error('地图场景已关闭');
        const options = validateMapExportOptions(rawOptions);
        const contentLayers = [
            this.territoryOwnershipLayer.group,
            this.countryLabelLayer.group,
            this.facilityLayer.group,
            this.worldPathLayer.group,
            this.annotationLayer.group,
            this.territoryPreviewLayer.group,
            this.territoryStrokeLayer.line,
        ];
        const previousVisibility = contentLayers.map((layer) => layer.visible);
        if (options.layers === 'terrain-only') contentLayers.forEach((layer) => { layer.visible = false; });
        const previousPixelRatio = this.renderer.getPixelRatio();
        const previousWidth = this.container.clientWidth || 1;
        const previousHeight = this.container.clientHeight || 1;
        this.renderer.setPixelRatio(1);
        this.renderer.setSize(options.width, options.height, false);
        this.camera.aspect = options.width / options.height;
        this.camera.updateProjectionMatrix();
        this.renderer.render(this.scene, this.camera);
        try {
            return await new Promise<Blob>((resolve, reject) => this.renderer.domElement.toBlob(
                (blob) => blob ? resolve(blob) : reject(new Error('浏览器无法生成 PNG')),
                'image/png',
            ));
        } finally {
            contentLayers.forEach((layer, index) => { layer.visible = previousVisibility[index]!; });
            this.renderer.setPixelRatio(previousPixelRatio);
            this.renderer.setSize(previousWidth, previousHeight, false);
            this.camera.aspect = previousWidth / previousHeight;
            this.camera.updateProjectionMatrix();
        }
    }

    dispose(): void {
        if (this.disposed) return;
        this.disposed = true;
        this.inputController.dispose();
        this.resizeObserver.disconnect();
        this.renderer.setAnimationLoop(null);
        this.territoryOwnershipLayer.dispose();
        this.territoryPreviewLayer.dispose();
        this.territoryStrokeLayer.dispose();
        this.countryLabelLayer.dispose();
        this.facilityLayer.dispose();
        this.worldPathLayer.dispose();
        this.annotationLayer.dispose();
        this.terrain.geometry.dispose();
        this.terrainMaterial.dispose();
        this.terrainPickMarkerGeometry?.dispose();
        this.terrainPickMarkerMaterial?.dispose();
        this.waterGeometry.dispose();
        this.waterMaterial.dispose();
        this.skyTexture.dispose();
        this.renderer.dispose();
        delete this.canvas.dataset.renderFps;
    }

    private readonly resize = (): void => {
        if (this.disposed) return;
        const width = this.container.clientWidth || 1;
        const height = this.container.clientHeight || 1;
        this.renderer.setSize(width, height);
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
    };

    private readonly render = (timestampMs?: number): void => {
        if (!this.disposed) {
            this.renderer.render(this.scene, this.camera);
            const fps = this.frameRateWindow.record(timestampMs ?? performance.now());
            if (fps !== null) this.canvas.dataset.renderFps = String(fps);
        }
    };

    private applyLayerVisibility(): void {
        const visibility = this.layerVisibility;
        this.terrain.visible = visibility.terrain;
        this.water.visible = visibility.terrain;
        this.territoryOwnershipLayer.landMesh.visible = visibility.territory
            && this.territoryOwnershipLayer.currentLandTexture !== null;
        this.territoryOwnershipLayer.waterMesh.visible = visibility.territory
            && this.territoryOwnershipLayer.currentWaterTexture !== null;
        this.territoryOwnershipLayer.boundaryLines.visible = visibility.borders
            && (this.territoryOwnershipLayer.boundaryLines.geometry.attributes.position?.count ?? 0) > 0;
        this.countryLabelLayer.group.visible = visibility.countryLabels;
        this.facilityLayer.group.visible = visibility.facilities;
        this.worldPathLayer.group.visible = visibility.paths;
        this.annotationLayer.group.visible = visibility.annotations;
    }
}
