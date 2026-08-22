import { describe, expect, it } from 'vitest';
import { UNCLAIMED_COUNTRY_ID } from '@/domain/identity';
import { TERRITORY_GRID_CELL_COUNT, TERRITORY_GRID_HEIGHT, TERRITORY_GRID_WIDTH } from './gridConfig';
import { territoryCellCenterPoint, territoryCellIndex } from './gridCoordinates';
import { createTerritoryOwnershipGrid } from './ownershipGrid';
import { resolveTerritoryOverlaySource, territoryOverlaySourceInvalidMessage } from './overlaySource';

function ownershipWithCountryCells(cells: readonly number[]) {
    const owners = new Uint32Array(TERRITORY_GRID_CELL_COUNT);
    for (const cell of cells) owners[cell] = 1;
    return createTerritoryOwnershipGrid([UNCLAIMED_COUNTRY_ID, 'country:a'], owners);
}

describe('territory overlay source', () => {
    it('accepts water and land agnostic endpoints in the same four-connected territory', () => {
        const cells = [
            territoryCellIndex(10, 10),
            territoryCellIndex(11, 10),
            territoryCellIndex(12, 10),
            territoryCellIndex(12, 11),
        ];
        const result = resolveTerritoryOverlaySource({
            ownership: ownershipWithCountryCells(cells),
            targetCountryId: 'country:a',
            start: territoryCellCenterPoint(10, 10),
            end: territoryCellCenterPoint(12, 11),
        });

        expect(result.status).toBe('valid');
        if (result.status !== 'valid') return;
        expect(result.componentFirstCellIndex).toBe(cells[0]);
        expect(result.componentCellCount).toBe(4);
        expect(result.componentId).toBe(`component:country:a:${cells[0]}`);
        expect(result.sourceComponent.bits[cells[3]! >>> 3]! & (1 << (cells[3]! & 7))).not.toBe(0);
    });

    it('rejects a flight from the mainland to an enclave of the same country', () => {
        const result = resolveTerritoryOverlaySource({
            ownership: ownershipWithCountryCells([
                territoryCellIndex(10, 10),
                territoryCellIndex(11, 10),
                territoryCellIndex(40, 40),
            ]),
            targetCountryId: 'country:a',
            start: territoryCellCenterPoint(10, 10),
            end: territoryCellCenterPoint(40, 40),
        });

        expect(result).toEqual({ status: 'invalid', reason: 'end-in-different-component' });
        expect(territoryOverlaySourceInvalidMessage('end-in-different-component')).toContain('同一片');
    });

    it.each([
        ['target-owner-missing', 'country:missing', territoryCellCenterPoint(10, 10), territoryCellCenterPoint(10, 10)],
        ['start-outside-target', 'country:a', territoryCellCenterPoint(9, 10), territoryCellCenterPoint(10, 10)],
        ['end-outside-target', 'country:a', territoryCellCenterPoint(10, 10), territoryCellCenterPoint(9, 10)],
        ['start-outside-map', 'country:a', { u: -0.1, v: 0.5 }, territoryCellCenterPoint(10, 10)],
        ['end-outside-map', 'country:a', territoryCellCenterPoint(10, 10), { u: 1.1, v: 0.5 }],
    ] as const)('reports %s without throwing', (reason, targetCountryId, start, end) => {
        expect(resolveTerritoryOverlaySource({
            ownership: ownershipWithCountryCells([territoryCellIndex(10, 10)]),
            targetCountryId,
            start,
            end,
        })).toEqual({ status: 'invalid', reason });
    });

    it('keeps unclaimed land as a valid special target', () => {
        const result = resolveTerritoryOverlaySource({
            ownership: ownershipWithCountryCells([territoryCellIndex(10, 10)]),
            targetCountryId: UNCLAIMED_COUNTRY_ID,
            start: territoryCellCenterPoint(0, 0),
            end: territoryCellCenterPoint(TERRITORY_GRID_WIDTH - 1, TERRITORY_GRID_HEIGHT - 1),
        });
        expect(result.status).toBe('valid');
    });
});
