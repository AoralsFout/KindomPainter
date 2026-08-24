import * as THREE from 'three';

export function createVerticalLeaderLine(
    startY: number,
    endY: number,
    color: THREE.ColorRepresentation,
    selected = false,
): THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial> {
    const length = Math.abs(endY - startY);
    const radius = THREE.MathUtils.clamp(length * 0.04, 0.0015, 0.008);
    const geometry = new THREE.CylinderGeometry(radius, radius, length, 8, 1, false);
    geometry.translate(0, (startY + endY) / 2, 0);
    const material = new THREE.MeshBasicMaterial({
        color: selected ? 0xffffff : color,
        transparent: true,
        opacity: selected ? 0.95 : 0.62,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
    });
    return new THREE.Mesh(geometry, material);
}
