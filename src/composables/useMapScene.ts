import { onMounted, onUnmounted, watch, type Ref } from 'vue';
import * as THREE from 'three';
import { useTerrainSeed } from '@/composables/useTerrainSeed';
import { elevationToRgb } from '@/terrain/color';
import { DEFAULT_TERRAIN_OPTIONS, terrainHeightAt } from '@/terrain/generator';

// ===== 地形网格：仅定义 Three.js 中的尺寸和精度 =====
const SEGMENTS_W = 200;
const SEGMENTS_H = 140;
const PLANE_W = 10;
const PLANE_H = 7;
const HEIGHT_SCALE = 0.1; // 把 [0,1] 高度的噪声值放大为世界单位

// ===== 摄像机:拖动平移,滚轮缩放高度;高度越低,倾角越大 =====
const HEIGHT_MIN = 0.3; // 最贴近地面的高度
const HEIGHT_MAX = 8; // 最远(俯视全图)的高度
const INITIAL_HEIGHT = 8;
const TILT_MIN = 0; // 高处:接近俯视
const TILT_MAX = 1.05; // 低处:倾角变大,贴近地面观察
const ZOOM_SPEED = 0.001;

// ===== 地图边界(摄像机限制范围)与海平面延伸 =====
const HALF_W = PLANE_W / 2; // 地图 x 半宽
const HALF_H = PLANE_H / 2; // 地图 z 半深
const SEA_HALF = 200; // 海面半边长:远超出地图,配合雾制造无限海平线
const FOG_NEAR = 10; // 雾起始距离
const FOG_FAR = 30; // 雾完全遮挡距离
const SKY_TOP = '#16324f'; // 天空顶部颜色
const SKY_HORIZON = '#a8c2cf'; // 地平线/雾颜色,与 scene.fog 一致

// 生成垂直渐变天空(顶部 → 地平线),地平线色与雾色一致以无缝衔接
const makeSkyGradient = (): THREE.CanvasTexture => {
    const canvas = document.createElement('canvas');
    canvas.width = 2;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
        gradient.addColorStop(0, SKY_TOP);
        gradient.addColorStop(1, SKY_HORIZON);
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
};

// 在指定容器/画布上构建可交互的三维地图场景
export function useMapScene(
    containerRef: Ref<HTMLElement | null>,
    canvasRef: Ref<HTMLCanvasElement | null>,
): void {
    const { noise } = useTerrainSeed();

    let renderer: THREE.WebGLRenderer | null = null;
    let scene: THREE.Scene | null = null;
    let camera: THREE.PerspectiveCamera | null = null;
    let terrain: THREE.Mesh | null = null;
    let material: THREE.MeshStandardMaterial | null = null;
    let geometry: THREE.PlaneGeometry | null = null;
    let waterGeometry: THREE.PlaneGeometry | null = null;
    let waterMaterial: THREE.MeshStandardMaterial | null = null;
    let skyTexture: THREE.CanvasTexture | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let eventCanvas: HTMLCanvasElement | null = null;

    // 摄像机状态:target 为地面瞄准点,height 为其上空高度
    const target = new THREE.Vector3(0, 0, 0);
    let height = INITIAL_HEIGHT;
    let dragging = false;
    let lastClientX = 0;
    let lastClientY = 0;
    const raycaster = new THREE.Raycaster();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const groundPoint = new THREE.Vector3();

    // 根据当前噪声种子构建地形网格:位移顶点高度 + 顶点着色
    const buildTerrain = (): THREE.PlaneGeometry => {
        const noiseFunction = noise.value;
        const geo = new THREE.PlaneGeometry(PLANE_W, PLANE_H, SEGMENTS_W, SEGMENTS_H);
        geo.rotateX(-Math.PI / 2); // 转为水平面,Y 轴向上

        const positions = geo.attributes.position as THREE.BufferAttribute;
        const colors = new Float32Array(positions.count * 3);
        const color = new THREE.Color();

        for (let i = 0; i < positions.count; i++) {
            const x = positions.getX(i);
            const z = positions.getZ(i);
            const u = x / PLANE_W + 0.5;
            const v = z / PLANE_H + 0.5;
            const h = terrainHeightAt(u, v, noiseFunction);
            positions.setY(i, (h - DEFAULT_TERRAIN_OPTIONS.seaLevel) * HEIGHT_SCALE);
            const [red, green, blue] = elevationToRgb(
                h,
                DEFAULT_TERRAIN_OPTIONS.seaLevel,
            );
            color.setRGB(red / 255, green / 255, blue / 255);
            colors[i * 3] = color.r;
            colors[i * 3 + 1] = color.g;
            colors[i * 3 + 2] = color.b;
        }

        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        geo.computeVertexNormals();

        geometry = geo;
        return geo;
    };

    // 射线与地面(y=0)的交点,拿不到时返回 null
    const groundAt = (ndc: THREE.Vector2): THREE.Vector3 | null => {
        if (!camera) return null;
        raycaster.setFromCamera(ndc, camera);
        const hit = raycaster.ray.intersectPlane(groundPlane, groundPoint);
        return hit ? hit.clone() : null;
    };

    // 高度 → 倾角:越低越斜,越高越接近俯视
    const tiltForHeight = (h: number): number => {
        const t = THREE.MathUtils.clamp((h - HEIGHT_MIN) / (HEIGHT_MAX - HEIGHT_MIN), 0, 1);
        return THREE.MathUtils.lerp(TILT_MAX, TILT_MIN, t);
    };

    // 按当前 target / height / tilt 摆放摄像机并看向瞄准点
    // 同时把摄像机位置限制在地图范围内:eye = (target.x, y, target.z + d)
    const placeCamera = () => {
        if (!camera) return;
        const tilt = tiltForHeight(height);
        const d = height * Math.tan(tilt); // 水平偏移量
        target.x = THREE.MathUtils.clamp(target.x, -HALF_W, HALF_W);
        target.z = THREE.MathUtils.clamp(target.z, -HALF_H - d, HALF_H - d);
        camera.position.set(target.x, target.y + height, target.z + d);
        camera.lookAt(target);
    };

    // 拖动:让拖住的地面点跟随鼠标,即平移摄像机 xy
    const handlePointerDown = (e: PointerEvent) => {
        if (e.button !== 0) return;
        dragging = true;
        lastClientX = e.clientX;
        lastClientY = e.clientY;
    };

    const handlePointerMove = (e: PointerEvent) => {
        if (!dragging || !camera || !renderer) return;
        const rect = renderer.domElement.getBoundingClientRect();
        const w = rect.width || 1;
        const h = rect.height || 1;
        const dx = e.clientX - lastClientX;
        const dy = e.clientY - lastClientY;
        lastClientX = e.clientX;
        lastClientY = e.clientY;

        const ndc = new THREE.Vector2(
            ((e.clientX - rect.left) / w) * 2 - 1,
            -(((e.clientY - rect.top) / h) * 2 - 1),
        );
        const g0 = groundAt(ndc);
        const g1 = groundAt(new THREE.Vector2(ndc.x + (2 * dx) / w, ndc.y - (2 * dy) / h));
        if (!g0 || !g1) return;
        target.add(g0.sub(g1));
        placeCamera();
    };

    const handlePointerUp = () => {
        dragging = false;
    };

    // 滚轮:直接缩放摄像机高度(倾角由 placeCamera 随高度自动推导)
    const handleWheel = (e: WheelEvent) => {
        e.preventDefault();
        height = THREE.MathUtils.clamp(height * Math.exp(e.deltaY * ZOOM_SPEED), HEIGHT_MIN, HEIGHT_MAX);
        placeCamera();
    };

    const animate = () => {
        if (renderer && scene && camera) renderer.render(scene, camera);
    };

    const resize = () => {
        const container = containerRef.value;
        if (!container || !renderer || !camera) return;
        const w = container.clientWidth || 1;
        const h = container.clientHeight || 1;
        renderer.setSize(w, h);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
    };

    const init = () => {
        const container = containerRef.value;
        const canvas = canvasRef.value;
        if (!container || !canvas) return;

        renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
        eventCanvas = canvas;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setSize(container.clientWidth || 1, container.clientHeight || 1);

        scene = new THREE.Scene();
        skyTexture = makeSkyGradient();
        scene.background = skyTexture; // 垂直渐变天空,地平线色与雾一致
        scene.fog = new THREE.Fog(new THREE.Color(SKY_HORIZON), FOG_NEAR, FOG_FAR); // 远处淡出到雾色 → 无限延伸感

        camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
        placeCamera();

        // 光照:环境光打底 + 平行光塑形山体明暗
        scene.add(new THREE.AmbientLight(0xffffff, 0.55));
        const sun = new THREE.DirectionalLight(0xffffff, 1.3);
        sun.position.set(6, 12, 4);
        scene.add(sun);

        material = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 1,
            metalness: 0,
        });
        terrain = new THREE.Mesh(buildTerrain(), material);
        scene.add(terrain);

        // 海平面:位于 y≈0 的半透明水面,向四周延伸出海平线。靠深度测试自动只覆盖海域——
        // 陆地先渲染写入深度,水面片段在陆地后方时被剔除,不会穿过山体
        const waterGeo = new THREE.PlaneGeometry(SEA_HALF * 2, SEA_HALF * 2);
        waterGeo.rotateX(-Math.PI / 2);
        waterMaterial = new THREE.MeshStandardMaterial({
            color: 0x2a6fa8,
            transparent: true,
            opacity: 0.6,
            roughness: 0.15,
            metalness: 0.05,
            depthWrite: false,
        });
        waterGeometry = waterGeo;
        const waterMesh = new THREE.Mesh(waterGeo, waterMaterial);
        waterMesh.position.y = 0.0001; // 略高于海平面,避免与海岸顶点 z-fighting
        waterMesh.renderOrder = 1;
        scene.add(waterMesh);

        resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(container);

        eventCanvas.addEventListener('pointerdown', handlePointerDown);
        window.addEventListener('pointermove', handlePointerMove);
        window.addEventListener('pointerup', handlePointerUp);
        eventCanvas.addEventListener('wheel', handleWheel, { passive: false });

        renderer.setAnimationLoop(animate);
    };

    // 种子变化时，只替换地形几何体。
    watch(noise, () => {
        if (!terrain) return;
        geometry?.dispose();
        terrain.geometry = buildTerrain();
    });

    onMounted(init);

    onUnmounted(() => {
        eventCanvas?.removeEventListener('pointerdown', handlePointerDown);
        eventCanvas?.removeEventListener('wheel', handleWheel);
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerup', handlePointerUp);
        resizeObserver?.disconnect();
        resizeObserver = null;
        renderer?.setAnimationLoop(null);
        geometry?.dispose();
        material?.dispose();
        waterGeometry?.dispose();
        waterMaterial?.dispose();
        skyTexture?.dispose();
        renderer?.dispose();
        renderer = null;
        scene = null;
        camera = null;
        terrain = null;
        geometry = null;
        material = null;
        waterGeometry = null;
        waterMaterial = null;
        skyTexture = null;
        eventCanvas = null;
    });
}
