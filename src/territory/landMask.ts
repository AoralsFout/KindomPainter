import type { TerrainConfig } from '@/domain/terrain';
import { createTerrainSampler } from '@/terrain/sampler';
import {
    TERRITORY_GRID_CELL_COUNT,
    TERRITORY_GRID_HEIGHT,
    TERRITORY_GRID_WIDTH,
} from './gridConfig';

export interface TerritoryLandMask {
    readonly width: typeof TERRITORY_GRID_WIDTH;
    readonly height: typeof TERRITORY_GRID_HEIGHT;
    readonly cellCount: typeof TERRITORY_GRID_CELL_COUNT;
    /** 每个格网单元占一位；按行优先、从左下开始，低位在前。 */
    readonly bits: Uint8Array;
    readonly landCellCount: number;
}

export type TerrainHeightSampler = (u: number, v: number) => number;

const BITS_PER_BYTE = 8;

function setLandBit(bits: Uint8Array, cellIndex: number): void {
    const byteIndex = cellIndex >>> 3;
    const bit = 1 << (cellIndex & 7);
    bits[byteIndex] = bits[byteIndex]! | bit;
}

/**
 * 将确定性高度函数栅格化为固定领土陆地掩码。
 *
 * 行号从逻辑地图底部向上增长；每个单元使用中心点采样。高度等于海平面的
 * 单元归为陆地，保证海岸阈值只有一个稳定定义。
 */
export function createTerritoryLandMaskFromSampler(
    sampleHeight: TerrainHeightSampler,
    seaLevel: number,
): TerritoryLandMask {
    const bits = new Uint8Array(Math.ceil(TERRITORY_GRID_CELL_COUNT / BITS_PER_BYTE));
    let landCellCount = 0;

    for (let row = 0; row < TERRITORY_GRID_HEIGHT; row++) {
        const v = (row + 0.5) / TERRITORY_GRID_HEIGHT;
        const rowOffset = row * TERRITORY_GRID_WIDTH;
        for (let column = 0; column < TERRITORY_GRID_WIDTH; column++) {
            const u = (column + 0.5) / TERRITORY_GRID_WIDTH;
            if (sampleHeight(u, v) < seaLevel) continue;
            setLandBit(bits, rowOffset + column);
            landCellCount++;
        }
    }

    return Object.freeze({
        width: TERRITORY_GRID_WIDTH,
        height: TERRITORY_GRID_HEIGHT,
        cellCount: TERRITORY_GRID_CELL_COUNT,
        bits,
        landCellCount,
    });
}

export function createTerritoryLandMask(config: TerrainConfig): TerritoryLandMask {
    return createTerritoryLandMaskFromSampler(createTerrainSampler(config), config.seaLevel);
}

export function isLandCell(mask: TerritoryLandMask, cellIndex: number): boolean {
    if (!Number.isSafeInteger(cellIndex) || cellIndex < 0 || cellIndex >= mask.cellCount) {
        throw new RangeError(`领土格网索引越界：${cellIndex}`);
    }
    const byte = mask.bits[cellIndex >>> 3]!;
    return (byte & (1 << (cellIndex & 7))) !== 0;
}
