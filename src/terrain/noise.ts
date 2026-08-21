import alea from 'alea';
import { createNoise2D, type NoiseFunction2D } from 'simplex-noise';

export interface FbmOptions {
    octaves: number;
    lacunarity: number;
    persistence: number;
    rotationStep: number;
}

export interface RidgedMultifractalOptions {
    octaves: number;
    lacunarity: number;
    gain: number;
    ridgeOffset: number;
}

export function createSeededNoise(seed: string): NoiseFunction2D {
    return createNoise2D(alea(seed));
}

// 分形布朗运动叠加。该函数不持有状态，可被任意地形生成器复用。
export function fbm(
    x: number,
    y: number,
    base: NoiseFunction2D,
    { octaves, lacunarity, persistence, rotationStep }: FbmOptions,
): number {
    let value = 0;
    let amplitude = 1;
    let frequency = 1;
    let angle = 0;

    for (let octave = 0; octave < octaves; octave++) {
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        const rotatedX = x * cosA - y * sinA;
        const rotatedY = x * sinA + y * cosA;

        value += amplitude * base(rotatedX * frequency, rotatedY * frequency);
        amplitude *= persistence;
        frequency *= lacunarity;
        angle += rotationStep;
    }

    return value;
}

// 山脊多重分形：前一八度会参与缩放当前八度，形成连续褶皱。
export function ridgedMultifractal(
    x: number,
    y: number,
    base: NoiseFunction2D,
    { octaves, lacunarity, gain, ridgeOffset }: RidgedMultifractalOptions,
): number {
    let value = 0;
    let frequency = 1;
    let amplitude = 0.5;
    let previous = 1;

    for (let octave = 0; octave < octaves; octave++) {
        const ridge = ridgeOffset - Math.abs(base(x * frequency, y * frequency));
        const sharpenedRidge = ridge * ridge;

        value += sharpenedRidge * amplitude * (1 + previous);
        previous = sharpenedRidge;
        frequency *= lacunarity;
        amplitude *= gain;
    }

    return value;
}
