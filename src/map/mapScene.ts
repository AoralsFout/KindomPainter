import * as THREE from 'three';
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
import { createTerrainGeometry, createTerrainWorldHeightSampler } from './terrainSurface';
import { clientToNdc, pickTerrainPoint, type TerrainPickResult } from './terrainPicker';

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
    private readonly waterGeometry: THREE.PlaneGeometry;
    private readonly waterMaterial: THREE.MeshStandardMaterial;
    private readonly skyTexture: THREE.CanvasTexture;
    private readonly resizeObserver: ResizeObserver;
    private terrainWorldHeight: (u: number, v: number) => number;
    private disposed = false;

    constructor(
        private readonly container: HTMLElement,
        canvas: HTMLCanvasElement,
        terrainConfig: TerrainConfig,
        terrainResolution: TerrainMeshResolution,
    ) {
        this.terrainWorldHeight = createTerrainWorldHeightSampler(terrainConfig);
        this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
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
        const water = new THREE.Mesh(this.waterGeometry, this.waterMaterial);
        water.position.y = 0.0001;
        water.renderOrder = 1;
        this.scene.add(water);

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
        this.terrainWorldHeight = createTerrainWorldHeightSampler(terrainConfig);
        previousGeometry.dispose();
    }

    /**
     * 从客户端像素坐标拾取真实地形表面，返回世界坐标与逻辑 (u, v)。
     * 命中的是位移后的三维网格而非 y=0 平面；地图之外的射线返回 null。
     */
    pickTerrain(clientX: number, clientY: number): TerrainPickResult | null {
        if (this.disposed) return null;
        const ndc = clientToNdc(clientX, clientY, this.container.getBoundingClientRect());
        this.camera.updateMatrixWorld();
        return pickTerrainPoint(this.camera, this.terrainWorldHeight, ndc.x, ndc.y);
    }

    dispose(): void {
        if (this.disposed) return;
        this.disposed = true;
        this.inputController.dispose();
        this.resizeObserver.disconnect();
        this.renderer.setAnimationLoop(null);
        this.terrain.geometry.dispose();
        this.terrainMaterial.dispose();
        this.waterGeometry.dispose();
        this.waterMaterial.dispose();
        this.skyTexture.dispose();
        this.renderer.dispose();
    }

    private readonly resize = (): void => {
        if (this.disposed) return;
        const width = this.container.clientWidth || 1;
        const height = this.container.clientHeight || 1;
        this.renderer.setSize(width, height);
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
    };

    private readonly render = (): void => {
        if (!this.disposed) this.renderer.render(this.scene, this.camera);
    };
}
