import { UNCLAIMED_COUNTRY_ID } from '@/domain/identity';
import type { Country, TimelineEvent, WorldDate } from '@/domain/model';
import { compareWorldDates, sortTimelineEvents } from '@/domain/timeline';
import { decodeTerritoryCellSet } from './cellSet';
import { TERRITORY_GRID_CELL_COUNT } from './gridConfig';
import { createTerritoryOwnershipGrid, type TerritoryOwnershipGrid } from './ownershipGrid';

interface ScopeCache {
    countryIds: string[];
    eventIds: string[];
    snapshots: Map<number, Uint32Array>;
}

export interface TerritorySnapshotCacheStats {
    readonly scopeCount: number;
    readonly snapshotCount: number;
    readonly cacheHits: number;
}

/** 可随时丢弃的派生缓存；事件日志始终是唯一事实来源。 */
export class TerritorySnapshotCache {
    private readonly scopes = new Map<string, ScopeCache>();
    private cacheHits = 0;

    constructor(private readonly snapshotInterval = 10, private readonly maximumScopes = 6) {
        if (!Number.isSafeInteger(snapshotInterval) || snapshotInterval <= 0) {
            throw new RangeError('快照间隔必须是正安全整数');
        }
    }

    replay(
        scopeKey: string,
        countries: readonly Country[],
        visibleEvents: readonly TimelineEvent[],
        date: WorldDate,
        eventId: string | null = null,
    ): TerritoryOwnershipGrid {
        const events = sortTimelineEvents(visibleEvents);
        const targetCount = eventId
            ? events.findIndex((event) => event.id === eventId) + 1
            : events.findIndex((event) => compareWorldDates(event.at, date) > 0);
        if (eventId && targetCount === 0) throw new Error(`无法定位不存在的时间线事件：${eventId}`);
        const appliedCount = targetCount < 0 ? events.length : targetCount;
        const countryIds = countries.map((country) => country.id);
        const eventIds = events.map((event) => event.id);
        const scope = this.prepareScope(scopeKey, countryIds, eventIds);
        let startCount = 0;
        let ownerIndexByCell = new Uint32Array(TERRITORY_GRID_CELL_COUNT);
        for (const [snapshotCount, snapshot] of scope.snapshots) {
            if (snapshotCount <= appliedCount && snapshotCount >= startCount) {
                startCount = snapshotCount;
                ownerIndexByCell = snapshot.slice();
            }
        }
        if (startCount > 0 || (appliedCount === 0 && scope.snapshots.has(0))) this.cacheHits++;

        const ownerIds = [UNCLAIMED_COUNTRY_ID, ...countryIds];
        const ownerIndexById = new Map(ownerIds.map((ownerId, index) => [ownerId, index]));
        if (ownerIndexById.size !== ownerIds.length) {
            throw new TypeError('领土回放的国家 ID 必须唯一且不能包含保留无主地 ID');
        }
        for (let index = startCount; index < appliedCount; index++) {
            const event = events[index]!;
            for (const change of event.changes) {
                if (change.type !== 'territory-overlay') continue;
                const targetOwnerIndex = ownerIndexById.get(change.targetCountryId);
                if (targetOwnerIndex === undefined) {
                    throw new Error(`领土覆盖引用了不存在的国家：${change.targetCountryId}`);
                }
                for (const cellIndex of decodeTerritoryCellSet(change.affectedCells)) {
                    ownerIndexByCell[cellIndex] = targetOwnerIndex;
                }
            }
            const completedCount = index + 1;
            if (completedCount % this.snapshotInterval === 0 || completedCount === appliedCount) {
                scope.snapshots.set(completedCount, ownerIndexByCell.slice());
            }
        }
        if (appliedCount === 0 && !scope.snapshots.has(0)) {
            scope.snapshots.set(0, ownerIndexByCell.slice());
        }
        return createTerritoryOwnershipGrid(ownerIds, ownerIndexByCell);
    }

    invalidateScope(scopeKey: string): void {
        this.scopes.delete(scopeKey);
    }

    clear(): void {
        this.scopes.clear();
        this.cacheHits = 0;
    }

    stats(): TerritorySnapshotCacheStats {
        let snapshotCount = 0;
        for (const scope of this.scopes.values()) snapshotCount += scope.snapshots.size;
        return Object.freeze({ scopeCount: this.scopes.size, snapshotCount, cacheHits: this.cacheHits });
    }

    private prepareScope(scopeKey: string, countryIds: string[], eventIds: string[]): ScopeCache {
        let scope = this.scopes.get(scopeKey);
        if (!scope || scope.countryIds.join('\0') !== countryIds.join('\0')) {
            scope = { countryIds: [...countryIds], eventIds: [...eventIds], snapshots: new Map() };
            this.scopes.delete(scopeKey);
            this.scopes.set(scopeKey, scope);
        } else {
            let commonPrefix = 0;
            while (commonPrefix < scope.eventIds.length
                && commonPrefix < eventIds.length
                && scope.eventIds[commonPrefix] === eventIds[commonPrefix]) commonPrefix++;
            if (commonPrefix < scope.eventIds.length) {
                for (const count of scope.snapshots.keys()) {
                    if (count > commonPrefix) scope.snapshots.delete(count);
                }
            }
            scope.eventIds = [...eventIds];
            this.scopes.delete(scopeKey);
            this.scopes.set(scopeKey, scope);
        }
        while (this.scopes.size > this.maximumScopes) {
            this.scopes.delete(this.scopes.keys().next().value!);
        }
        return scope;
    }
}
