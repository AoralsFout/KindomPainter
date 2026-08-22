export const MAP_WIDTH = 10;
export const MAP_HEIGHT = 7;
export const TERRAIN_HEIGHT_SCALE = 0.1;

// B-04 接入显示质量设置前保持现有 200×140 行为。
export const INITIAL_TERRAIN_RESOLUTION = Object.freeze({
    segmentsWidth: 200,
    segmentsHeight: 140,
});

export const CAMERA_HEIGHT_MIN = 0.3;
export const CAMERA_HEIGHT_MAX = 8;
export const CAMERA_INITIAL_HEIGHT = 8;
export const CAMERA_TILT_MIN = 0;
export const CAMERA_TILT_MAX = 1.05;
export const CAMERA_ZOOM_SPEED = 0.001;
export const CAMERA_ROTATE_SPEED = 0.005;
export const CAMERA_TILT_ROTATE_MAX = 1.25;

export const SEA_HALF_SIZE = 200;
export const FOG_NEAR = 10;
export const FOG_FAR = 30;
export const SKY_TOP = '#16324f';
export const SKY_HORIZON = '#a8c2cf';
