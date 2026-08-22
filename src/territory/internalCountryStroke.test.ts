import { describe, expect, it } from 'vitest';
import {
    findInternalTerritoryEnclosure,
    type GridCellMask,
} from './enclosure';
import {
    TERRITORY_GRID_CELL_COUNT,
    TERRITORY_GRID_HEIGHT,
    TERRITORY_GRID_WIDTH,
} from './gridConfig';
import { territoryCellCenterPoint } from './gridCoordinates';
import { prepareInternalCountryStroke } from './internalCountryStroke';

const SOURCE_CHARS = new Set(['U', 'R', 'X', 'V', 'W', 'Q']);
const BARRIER_CHARS = new Set(['R', 'r', 'Q']);
const WATER_CHARS = new Set(['~', 'V', 'W', 'Q']);
const EXPECTED_CHARS = new Set(['R', 'X', 'W', 'Q']);

function createMask(width: number, height: number, cells: Iterable<number>): GridCellMask {
    const cellCount = width * height;
    const bits = new Uint8Array(Math.ceil(cellCount / 8));
    for (const cellIndex of cells) {
        bits[cellIndex >>> 3] = bits[cellIndex >>> 3]! | (1 << (cellIndex & 7));
    }
    return { width, height, cellCount, bits };
}

function parseFixture(rowsFromTop: readonly string[]): {
    landMask: GridCellMask;
    sourceComponent: GridCellMask;
    closedBarrier: GridCellMask;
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
        }
    }
    expectedCells.sort((left, right) => left - right);
    return {
        landMask: createMask(width, height, land),
        sourceComponent: createMask(width, height, source),
        closedBarrier: createMask(width, height, barrier),
        expectedCells,
        expectedInteriorLandCount,
        expectedBoundaryLandCount,
        expectedInteriorWaterCount,
        expectedBoundaryWaterCount,
    };
}

const validFixtures = [
    {
        name: '内陆最小闭环',
        rows: ['UUUUU', 'URRRU', 'URXRU', 'URRRU', 'UUUUU'],
    },
    {
        name: '较大的内部国家',
        rows: ['UUUUUUU', 'URRRRRU', 'URXXXRU', 'URXXXRU', 'URRRRRU', 'UUUUUUU'],
    },
    {
        name: '新国家内部保留湖泊',
        rows: ['UUUUUUU', 'URRRRRU', 'URXWXRU', 'URXXXRU', 'URRRRRU', 'UUUUUUU'],
    },
    {
        name: '新国家边界可以跨越水域',
        rows: ['UUUUUUU', 'URRQQRU', 'URXWWRU', 'URXXXRU', 'URRRRRU', 'UUUUUUU'],
    },
    {
        name: '无主岛屿内部建国',
        rows: ['~~~~~~~', '~UUUUU~', '~URRRU~', '~URXRU~', '~URRRU~', '~UUUUU~', '~~~~~~~'],
    },
    {
        name: '其他国家位于闭环外仍可建国',
        rows: ['UUCUUUU', 'UUUUUUU', 'UURRRUU', 'UURXRUU', 'UURRRUU', 'UUUUUUU', 'UUUUUUU'],
    },
    {
        name: '通过狭窄通道连接的无主区域',
        rows: ['~~~~~~~~~', '~~~~UUUU~', '~~~~URRR~', 'UUUUURXR~', '~~~~URRR~', '~~~~UUUU~', '~~~~~~~~~'],
    },
    {
        name: '闭环可以贴近地图边缘',
        rows: ['RRRUU', 'RXRUU', 'RRRUU', 'UUUUU', 'UUUUU'],
    },
    {
        name: '一次闭合轨迹包含两个内部区域',
        rows: ['UUUUUUUUU', 'URRRURRRU', 'URXRURXRU', 'URRRRRRRU', 'UUUUUUUUU'],
    },
] as const;

describe('internal unclaimed territory enclosure fixtures', () => {
    it.each(validFixtures)('$name', ({ rows }) => {
        const fixture = parseFixture(rows);
        const result = findInternalTerritoryEnclosure(fixture);

        expect(result.status).toBe('valid');
        if (result.status !== 'valid') return;
        expect([...result.cells]).toEqual(fixture.expectedCells);
        expect(result.interiorLandCellCount).toBe(fixture.expectedInteriorLandCount);
        expect(result.boundaryLandCellCount).toBe(fixture.expectedBoundaryLandCount);
        expect(result.interiorWaterCellCount).toBe(fixture.expectedInteriorWaterCount);
        expect(result.boundaryWaterCellCount).toBe(fixture.expectedBoundaryWaterCount);
    });

    it('rejects a loop that encloses an existing country', () => {
        const fixture = parseFixture(['UUUUU', 'URRRU', 'URCRU', 'URRRU', 'UUUUU']);
        expect(findInternalTerritoryEnclosure(fixture)).toEqual({
            status: 'invalid',
            reason: 'encloses-non-source-territory',
        });
    });

    it('rejects a stroke that leaves its unclaimed source component', () => {
        const fixture = parseFixture(['UUUUU', 'URrRU', 'URXRU', 'URRRU', 'UUUUU']);
        expect(findInternalTerritoryEnclosure(fixture)).toEqual({
            status: 'invalid',
            reason: 'stroke-leaves-source-component',
        });
    });

    it('rejects open or disconnected barriers without inventing an interior', () => {
        expect(findInternalTerritoryEnclosure(parseFixture([
            'UUUUU',
            'URRRU',
            'UUUUU',
            'UUUUU',
        ]))).toEqual({ status: 'invalid', reason: 'no-enclosed-territory' });
        expect(findInternalTerritoryEnclosure(parseFixture([
            'UUUUU',
            'URURU',
            'UUUUU',
            'UUUUU',
        ]))).toEqual({ status: 'invalid', reason: 'barrier-not-connected' });
    });

    it('rejects a pure-water founding territory even when the loop is closed', () => {
        const fixture = parseFixture([
            'VVVVV',
            'VQQQV',
            'VQWQV',
            'VQQQV',
            'VVVVV',
        ]);
        expect(findInternalTerritoryEnclosure(fixture)).toEqual({
            status: 'invalid',
            reason: 'no-land-in-enclosure',
        });
    });
});

describe('internal country stroke preparation', () => {
    it('accepts an exact closed stroke and stores no duplicated closing point', () => {
        const first = territoryCellCenterPoint(100, 100);
        const result = prepareInternalCountryStroke([
            first,
            territoryCellCenterPoint(140, 100),
            territoryCellCenterPoint(140, 140),
            territoryCellCenterPoint(100, 140),
            first,
        ]);

        expect(result.status).toBe('valid');
        if (result.status !== 'valid') return;
        expect(result.closureDistanceCells).toBe(0);
        expect(result.simplifiedPoints.at(-1)).not.toEqual(result.simplifiedPoints[0]);
        expect(result.closedBarrier.cells.length).toBeGreaterThan(150);
    });

    it('auto-closes nearby endpoints and rejects endpoints beyond the threshold', () => {
        const points = [
            territoryCellCenterPoint(200, 200),
            territoryCellCenterPoint(240, 200),
            territoryCellCenterPoint(240, 240),
            territoryCellCenterPoint(200, 201),
        ];
        const accepted = prepareInternalCountryStroke(points, { maximumClosureDistanceCells: 2 });
        const rejected = prepareInternalCountryStroke(points, { maximumClosureDistanceCells: 0.5 });

        expect(accepted.status).toBe('valid');
        expect(accepted.closureDistanceCells).toBeCloseTo(1, 10);
        expect(rejected.status).toBe('invalid');
        expect(rejected).toMatchObject({ status: 'invalid', reason: 'endpoints-too-far' });
        expect(rejected.closureDistanceCells).toBeCloseTo(1, 10);
    });

    it('rejects too few or degenerate points', () => {
        const first = territoryCellCenterPoint(10, 10);
        expect(prepareInternalCountryStroke([first, territoryCellCenterPoint(11, 10)]))
            .toEqual({ status: 'invalid', reason: 'not-enough-points' });
        expect(prepareInternalCountryStroke([
            first,
            territoryCellCenterPoint(11, 10),
            first,
        ])).toEqual({ status: 'invalid', reason: 'degenerate-stroke' });
    });

    it('feeds a near-closed real fixed-grid stroke into internal enclosure', () => {
        const prepared = prepareInternalCountryStroke([
            territoryCellCenterPoint(300, 300),
            territoryCellCenterPoint(360, 300),
            territoryCellCenterPoint(360, 360),
            territoryCellCenterPoint(300, 360),
            territoryCellCenterPoint(300, 301),
        ]);
        expect(prepared.status).toBe('valid');
        if (prepared.status !== 'valid') return;
        const fullBits = new Uint8Array(Math.ceil(TERRITORY_GRID_CELL_COUNT / 8)).fill(0xff);
        const fullMask: GridCellMask = {
            width: TERRITORY_GRID_WIDTH,
            height: TERRITORY_GRID_HEIGHT,
            cellCount: TERRITORY_GRID_CELL_COUNT,
            bits: fullBits,
        };

        const result = findInternalTerritoryEnclosure({
            landMask: fullMask,
            sourceComponent: fullMask,
            closedBarrier: prepared.closedBarrier,
        });
        expect(result.status).toBe('valid');
        if (result.status !== 'valid') return;
        expect(result.interiorLandCellCount).toBeGreaterThan(3_000);
        expect(result.boundaryLandCellCount).toBeGreaterThan(200);
        expect(result.interiorWaterCellCount).toBe(0);
        expect(result.boundaryWaterCellCount).toBe(0);
    });
});
