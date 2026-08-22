import { describe, expect, it } from 'vitest';
import {
    findTerritoryEnclosure,
    type GridCellMask,
} from './enclosure';
import {
    TERRITORY_GRID_CELL_COUNT,
    TERRITORY_GRID_HEIGHT,
    TERRITORY_GRID_WIDTH,
} from './gridConfig';

const SOURCE_CHARS = new Set(['S', 'P', 'Q', 'T']);
const BARRIER_CHARS = new Set(['B', 'b', 'P', 'Q', 'T']);
const WATER_CHARS = new Set(['~', 'W', 'b']);
const EXPECTED_CHARS = new Set(['B', 'X', 'W', 'b']);

function createMask(width: number, height: number, cells: Iterable<number>): GridCellMask {
    const cellCount = width * height;
    const bits = new Uint8Array(Math.ceil(cellCount / 8));
    for (const cellIndex of cells) {
        bits[cellIndex >>> 3] = bits[cellIndex >>> 3]! | (1 << (cellIndex & 7));
    }
    return { width, height, cellCount, bits };
}

function allCells(width: number, height: number): number[] {
    return Array.from({ length: width * height }, (_, index) => index);
}

function parseFixture(rowsFromTop: readonly string[]): {
    landMask: GridCellMask;
    sourceComponent: GridCellMask;
    barrier: GridCellMask;
    startCellIndex: number;
    endCellIndex: number;
    expectedCells: number[];
    expectedInteriorLandCount: number;
    expectedBoundaryLandCount: number;
    expectedInteriorWaterCount: number;
    expectedBoundaryWaterCount: number;
} {
    const height = rowsFromTop.length;
    const width = rowsFromTop[0]!.length;
    expect(rowsFromTop.every((row) => row.length === width)).toBe(true);
    const land: number[] = [];
    const source: number[] = [];
    const barrier: number[] = [];
    const expectedCells: number[] = [];
    let startCellIndex = -1;
    let endCellIndex = -1;
    let expectedInteriorLandCount = 0;
    let expectedBoundaryLandCount = 0;
    let expectedInteriorWaterCount = 0;
    let expectedBoundaryWaterCount = 0;

    for (let topRow = 0; topRow < height; topRow++) {
        const row = height - 1 - topRow;
        for (let column = 0; column < width; column++) {
            const character = rowsFromTop[topRow]![column]!;
            const cellIndex = row * width + column;
            if (!WATER_CHARS.has(character)) land.push(cellIndex);
            if (SOURCE_CHARS.has(character)) source.push(cellIndex);
            if (BARRIER_CHARS.has(character)) barrier.push(cellIndex);
            if (EXPECTED_CHARS.has(character)) {
                expectedCells.push(cellIndex);
                const isLand = !WATER_CHARS.has(character);
                const isBoundary = BARRIER_CHARS.has(character);
                if (isLand && isBoundary) expectedBoundaryLandCount++;
                else if (isLand) expectedInteriorLandCount++;
                else if (isBoundary) expectedBoundaryWaterCount++;
                else expectedInteriorWaterCount++;
            }
            if (character === 'P') startCellIndex = cellIndex;
            if (character === 'Q') endCellIndex = cellIndex;
        }
    }
    expect(startCellIndex).toBeGreaterThanOrEqual(0);
    expect(endCellIndex).toBeGreaterThanOrEqual(0);
    expectedCells.sort((left, right) => left - right);
    return {
        landMask: createMask(width, height, land),
        sourceComponent: createMask(width, height, source),
        barrier: createMask(width, height, barrier),
        startCellIndex,
        endCellIndex,
        expectedCells,
        expectedInteriorLandCount,
        expectedBoundaryLandCount,
        expectedInteriorWaterCount,
        expectedBoundaryWaterCount,
    };
}

const validFixtures = [
    {
        name: '上侧矩形扩张',
        rows: [
            '.......',
            '..BBB..',
            '..BXB..',
            '..PSQ..',
            '..SSS..',
            '..SSS..',
            '.......',
        ],
    },
    {
        name: '下侧反向扩张',
        rows: [
            '.......',
            '..SSS..',
            '..SSS..',
            '..PSQ..',
            '..BXB..',
            '..BBB..',
            '.......',
        ],
    },
    {
        name: '单格出口后的狭长区域',
        rows: [
            '.........',
            '..BBBBB..',
            '..BXXXB..',
            '..BXXXB..',
            '..PSSSQ..',
            '..SSSSS..',
            '.........',
        ],
    },
    {
        name: '一次轨迹产生两个候选区域',
        rows: [
            '.........',
            '..BBB....',
            '..BXB....',
            '..PTT....',
            '..TTT....',
            '..TTQ....',
            '..BXB....',
            '..BBB....',
            '.........',
        ],
    },
    {
        name: '既有领土孔洞不被无关画线纳入',
        rows: [
            '.........',
            '..BBBBB..',
            '..BXXXB..',
            '..PSSSQ..',
            '..SSSSS..',
            '..SSHSS..',
            '..SSSSS..',
            '..SSSSS..',
            '.........',
        ],
    },
    {
        name: '闭合区中的湖泊一并纳入领土',
        rows: [
            '.........',
            '..BBBBB..',
            '..BXWXB..',
            '..PSSSQ..',
            '..SSSSS..',
            '.........',
        ],
    },
    {
        name: '既有国家可以向纯水域扩张',
        rows: [
            '.........',
            '..bbbbb..',
            '..bWWWb..',
            '..PSSSQ..',
            '..SSSSS..',
            '.........',
        ],
    },
    {
        name: '地图边缘参与闭合',
        rows: [
            '.......',
            'BBBPS..',
            'BXXSS..',
            'BXXSS..',
            'BXXSS..',
            'BBBQS..',
            '.......',
        ],
    },
    {
        name: '凹形源区域以不同边段补齐',
        rows: [
            '.........',
            '..BBBB...',
            '..BXXB...',
            '..PXTB...',
            '..SSQ....',
            '..SSS....',
            '.........',
        ],
    },
] as const;

describe('connected territory boundary completion fixtures', () => {
    it.each(validFixtures)('$name', ({ rows }) => {
        const fixture = parseFixture(rows);
        const result = findTerritoryEnclosure(fixture);

        expect(result.status).toBe('valid');
        if (result.status !== 'valid') return;
        expect([...result.cells]).toEqual(fixture.expectedCells);
        expect(result.interiorLandCellCount).toBe(fixture.expectedInteriorLandCount);
        expect(result.boundaryLandCellCount).toBe(fixture.expectedBoundaryLandCount);
        expect(result.interiorWaterCellCount).toBe(fixture.expectedInteriorWaterCount);
        expect(result.boundaryWaterCellCount).toBe(fixture.expectedBoundaryWaterCount);
        for (const cellIndex of result.cells) {
            expect(result.bits[cellIndex >>> 3]! & (1 << (cellIndex & 7))).not.toBe(0);
        }
    });

    it.each([
        {
            name: '线条没有离开源区域',
            reason: 'stroke-does-not-leave-source-component',
            rows: ['.....', '.SSS.', '.PTQ.', '.SSS.', '.....'],
        },
        {
            name: '紧贴边界但没有围出内部单元',
            reason: 'no-enclosed-territory',
            rows: ['.......', '..BBB..', '..PSQ..', '..SSS..', '.......'],
        },
        {
            name: '屏障含断开的杂散单元',
            reason: 'barrier-not-connected',
            rows: ['.......', '..BBB..', '..BXB..', '..PSQ.B', '..SSS..', '.......'],
        },
    ] as const)('拒绝：$name', ({ rows, reason }) => {
        const result = findTerritoryEnclosure(parseFixture(rows));
        expect(result).toEqual({ status: 'invalid', reason });
    });

    it('distinguishes invalid endpoints and incompatible masks', () => {
        const fixture = parseFixture(validFixtures[0].rows);
        const outsideIndex = 0;

        expect(findTerritoryEnclosure({
            ...fixture,
            startCellIndex: outsideIndex,
        })).toEqual({ status: 'invalid', reason: 'start-outside-source-component' });
        expect(findTerritoryEnclosure({
            ...fixture,
            endCellIndex: outsideIndex,
        })).toEqual({ status: 'invalid', reason: 'end-outside-source-component' });
        expect(() => findTerritoryEnclosure({
            ...fixture,
            barrier: createMask(2, 2, []),
        })).toThrow(RangeError);
    });

    it('accepts an existing source component that contains owned water', () => {
        const fixture = parseFixture(validFixtures[0].rows);
        const landBits = fixture.landMask.bits.slice();
        const sourceCell = fixture.startCellIndex;
        const byteIndex = sourceCell >>> 3;
        landBits[byteIndex] = landBits[byteIndex]! & ~(1 << (sourceCell & 7));

        const result = findTerritoryEnclosure({
            ...fixture,
            landMask: { ...fixture.landMask, bits: landBits },
        });
        expect(result.status).toBe('valid');
    });

    it('handles the complete fixed territory grid within the synchronous algorithm gate', () => {
        const width = TERRITORY_GRID_WIDTH;
        const height = TERRITORY_GRID_HEIGHT;
        const sourceCells: number[] = [];
        const barrierCells: number[] = [];
        for (let row = 250; row <= 400; row++) {
            for (let column = 300; column <= 500; column++) {
                sourceCells.push(row * width + column);
            }
        }
        for (let row = 400; row <= 500; row++) {
            barrierCells.push(row * width + 300, row * width + 500);
        }
        for (let column = 301; column < 500; column++) {
            barrierCells.push(500 * width + column);
        }
        const startedAt = performance.now();
        const result = findTerritoryEnclosure({
            landMask: createMask(width, height, allCells(width, height)),
            sourceComponent: createMask(width, height, sourceCells),
            barrier: createMask(width, height, barrierCells),
            startCellIndex: 400 * width + 300,
            endCellIndex: 400 * width + 500,
        });
        const elapsedMs = performance.now() - startedAt;

        expect(result.status).toBe('valid');
        if (result.status !== 'valid') return;
        expect(result.interiorLandCellCount).toBe(199 * 99);
        expect(result.boundaryLandCellCount).toBe(399);
        expect(result.interiorWaterCellCount).toBe(0);
        expect(result.boundaryWaterCellCount).toBe(0);
        expect(result.cells).toHaveLength(199 * 99 + 399);
        expect(elapsedMs).toBeLessThan(2_000);
        expect(result.cells.at(-1)).toBeLessThan(TERRITORY_GRID_CELL_COUNT);
        expect(height).toBe(TERRITORY_GRID_HEIGHT);
    });
});
