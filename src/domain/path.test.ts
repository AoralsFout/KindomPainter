import { describe, expect, it } from 'vitest';
import { createEmptyWorldProject } from './project';
import { appendWorldPath } from './path';
import { replayWorldContent } from './contentReplay';

describe('appendWorldPath', () => {
    it('stores ordered points and replays only at or after its date', () => {
        const empty = createEmptyWorldProject({ id: 'project-path', rootBranchId: 'root' });
        const result = appendWorldPath({
            project: empty, branchId: 'root', at: { year: 12 }, kind: 'trade-route',
            name: '  丝路  ', points: [{ u: 0.1, v: 0.2 }, { u: 0.5, v: 0.4 }, { u: 0.8, v: 0.7 }],
            pathId: 'path-1', eventId: 'event-1',
        });
        expect(result.path.name).toBe('丝路');
        expect(result.path.points).toEqual([{ u: 0.1, v: 0.2 }, { u: 0.5, v: 0.4 }, { u: 0.8, v: 0.7 }]);
        expect(replayWorldContent(result.project.branches[0]!.events, { year: 11 }).paths).toHaveLength(0);
        expect(replayWorldContent(result.project.branches[0]!.events, { year: 12 }).paths[0]).toEqual(result.path);
    });

    it('deduplicates double-click points and rejects a degenerate path', () => {
        const project = createEmptyWorldProject({ id: 'project-path', rootBranchId: 'root' });
        const input = { project, branchId: 'root', at: { year: 0 }, kind: 'road' as const };
        expect(appendWorldPath({ ...input, points: [{ u: 0.1, v: 0.1 }, { u: 0.8, v: 0.8 }, { u: 0.8, v: 0.8 }] }).path.points).toHaveLength(2);
        expect(() => appendWorldPath({ ...input, points: [{ u: 0.1, v: 0.1 }, { u: 0.1, v: 0.1 }] })).toThrow('至少需要两个');
    });
});
