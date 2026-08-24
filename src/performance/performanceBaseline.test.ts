import { describe, expect, it } from 'vitest';
import type { Country, TimelineEvent } from '@/domain/model';
import { sortTimelineEvents } from '@/domain/timeline';
import { replayTerritoryOwnership } from '@/territory/ownershipReplay';
import { createTerritoryOwnershipRenderData } from '@/territory/ownershipRender';
import {
    TERRITORY_GRID_CELL_COUNT,
    TERRITORY_GRID_HEIGHT,
    TERRITORY_GRID_WIDTH,
} from '@/territory/gridConfig';
import { UNCLAIMED_COUNTRY_ID } from '@/domain/identity';
import { createTerrainGeometry } from '@/map/terrainSurface';
import { createDefaultTerrainConfig } from '@/domain/terrain';
import { terrainMeshResolution } from '@/terrain/quality';

const COUNTRIES: Country[] = Array.from({ length: 8 }, (_, index) => ({
    id: `country:${index}`,
    name: `基线国家 ${index}`,
    color: ['#0072B2', '#D55E00', '#009E73', '#CC79A7'][index % 4]!,
}));

function timelineFixture(count: number): TimelineEvent[] {
    return Array.from({ length: count }, (_, index) => ({
        id: `event:${String(count - index).padStart(6, '0')}`,
        at: { year: (index * 37) % 5000 },
        order: index % 3,
        title: `性能事件 ${index}`,
        tags: ['baseline'],
        relatedCountryIds: [],
        changes: [],
    }));
}

function ownershipEvents(): TimelineEvent[] {
    const stripe = Math.floor(TERRITORY_GRID_CELL_COUNT / 100);
    return Array.from({ length: 100 }, (_, index) => ({
        id: `overlay:${index}`,
        at: { year: index },
        order: 0,
        title: `覆盖 ${index}`,
        tags: [],
        relatedCountryIds: [COUNTRIES[index % COUNTRIES.length]!.id],
        changes: [{
            type: 'territory-overlay' as const,
            targetCountryId: COUNTRIES[index % COUNTRIES.length]!.id,
            sourceComponentId: 'performance-baseline',
            stroke: [{ u: 0, v: 0 }],
            affectedCells: {
                encoding: 'rle-v1' as const,
                runs: [{ start: index * stripe, length: index === 99 ? TERRITORY_GRID_CELL_COUNT - index * stripe : stripe }],
            },
        }],
    }));
}

function mebibytes(bytes: number): number {
    return Math.round(bytes / 1024 / 1024 * 100) / 100;
}

describe('repeatable MVP performance baseline', () => {
    it('sorts a 10,000-event timeline within 250 ms', () => {
        const events = timelineFixture(10_000);
        const startedAt = performance.now();
        const sorted = sortTimelineEvents(events);
        const elapsedMs = performance.now() - startedAt;
        console.info(`[performance] timeline-sort events=10000 elapsedMs=${elapsedMs.toFixed(2)}`);
        expect(sorted).toHaveLength(10_000);
        expect(elapsedMs).toBeLessThan(250);
    });

    it('replays and renders 100 overlays on the fixed 1024x716 grid within 2 seconds', () => {
        const events = ownershipEvents();
        const replayStartedAt = performance.now();
        const ownership = replayTerritoryOwnership(COUNTRIES, events, { year: 99 });
        const replayMs = performance.now() - replayStartedAt;
        const landBits = new Uint8Array(Math.ceil(TERRITORY_GRID_CELL_COUNT / 8));
        landBits.fill(0xff);
        const renderStartedAt = performance.now();
        const render = createTerritoryOwnershipRenderData({
            width: TERRITORY_GRID_WIDTH,
            height: TERRITORY_GRID_HEIGHT,
            ownerIds: ownership.ownerIds,
            ownerIndexByCell: ownership.ownerIndexByCell,
            landBits,
            ownerColors: [null, ...COUNTRIES.map((country) => country.color)],
        });
        const renderMs = performance.now() - renderStartedAt;
        const bytes = ownership.ownerIndexByCell.byteLength
            + landBits.byteLength
            + render.land.data.byteLength
            + render.water.data.byteLength
            + render.boundaryUvSegments.byteLength;
        console.info(`[performance] grid-replay overlays=100 replayMs=${replayMs.toFixed(2)} renderMs=${renderMs.toFixed(2)} buffersMiB=${mebibytes(bytes)}`);
        expect(replayMs).toBeLessThan(2_000);
        expect(renderMs).toBeLessThan(2_000);
        expect(mebibytes(bytes)).toBeLessThan(12);
    });

    it('builds the 960x672 high-detail terrain within 4 seconds and records buffer memory', () => {
        const startedAt = performance.now();
        const geometry = createTerrainGeometry(
            createDefaultTerrainConfig('performance-baseline'),
            terrainMeshResolution('high'),
        );
        const elapsedMs = performance.now() - startedAt;
        const bytes = Object.values(geometry.attributes)
            .reduce((sum, attribute) => sum + (attribute.array?.byteLength ?? 0), 0)
            + (geometry.index?.array.byteLength ?? 0);
        console.info(`[performance] terrain-high vertices=${geometry.attributes.position!.count} elapsedMs=${elapsedMs.toFixed(2)} buffersMiB=${mebibytes(bytes)}`);
        geometry.dispose();
        expect(elapsedMs).toBeLessThan(4_000);
        expect(mebibytes(bytes)).toBeLessThan(80);
    });
});
