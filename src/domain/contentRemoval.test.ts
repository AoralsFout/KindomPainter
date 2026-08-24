import { describe, expect, it } from 'vitest';
import { appendWorldAnnotation } from './annotation';
import { createBranch } from './branchManagement';
import { resolveVisibleBranchEvents } from './branchVisibility';
import { appendContentRemoval } from './contentRemoval';
import { replayWorldContent } from './contentReplay';
import { appendFacility } from './facility';
import { appendWorldPath } from './path';
import { createEmptyWorldProject } from './project';

describe('dated content removal', () => {
    it('keeps facilities, paths and annotations before their disappearance year', () => {
        const empty = createEmptyWorldProject({ id: 'removal-project', rootBranchId: 'root' });
        const facility = appendFacility({
            project: empty, branchId: 'root', at: { year: 2 }, facilityId: 'facility-1', eventId: 'event-facility',
            name: '旧港', icon: 'port', color: '#2f8fba', size: 0.1, position: { u: 0.2, v: 0.3 },
        });
        const path = appendWorldPath({
            project: facility.project, branchId: 'root', at: { year: 3 }, pathId: 'path-1', eventId: 'event-path',
            kind: 'road', name: '旧道', points: [{ u: 0.1, v: 0.1 }, { u: 0.4, v: 0.4 }],
        });
        const annotation = appendWorldAnnotation({
            project: path.project, branchId: 'root', at: { year: 4 }, annotationId: 'annotation-1', eventId: 'event-annotation',
            annotation: { kind: 'text', text: '旧界碑', position: { u: 0.5, v: 0.5 } },
        });
        const removedFacility = appendContentRemoval({ project: annotation.project, branchId: 'root', at: { year: 10 }, kind: 'facility', entityId: 'facility-1', eventId: 'remove-facility' });
        const removedPath = appendContentRemoval({ project: removedFacility.project, branchId: 'root', at: { year: 10 }, kind: 'path', entityId: 'path-1', eventId: 'remove-path' });
        const removedAnnotation = appendContentRemoval({ project: removedPath.project, branchId: 'root', at: { year: 10 }, kind: 'annotation', entityId: 'annotation-1', eventId: 'remove-annotation' });
        const events = removedAnnotation.project.branches[0]!.events;

        expect(replayWorldContent(events, { year: 9 })).toMatchObject({
            facilities: [{ id: 'facility-1' }],
            paths: [{ id: 'path-1' }],
            annotations: [{ id: 'annotation-1' }],
        });
        expect(replayWorldContent(events, { year: 10 })).toEqual({ facilities: [], paths: [], annotations: [] });
        expect(events.slice(-3).map((event) => event.changes[0]?.type)).toEqual([
            'facility-remove', 'path-remove', 'annotation-remove',
        ]);
    });

    it('rejects removing content that is not visible at the current year', () => {
        const project = createEmptyWorldProject({ rootBranchId: 'root' });
        expect(() => appendContentRemoval({
            project, branchId: 'root', at: { year: 0 }, kind: 'facility', entityId: 'missing',
        })).toThrow('当前年份没有可删除的设施');
    });

    it('removes inherited content only from the active descendant branch', () => {
        const empty = createEmptyWorldProject({ rootBranchId: 'root' });
        const created = appendFacility({
            project: empty, branchId: 'root', at: { year: 2 }, facilityId: 'facility-1', eventId: 'event-create',
            name: '分歧城', icon: 'city', color: '#d96f4b', size: 0.1, position: { u: 0.5, v: 0.5 },
        });
        const branched = createBranch({
            project: created.project, sourceBranchId: 'root', forkAt: { year: 2 },
            forkAfterEventId: 'event-create', name: '衰亡线', branchId: 'child',
        });
        const removed = appendContentRemoval({
            project: branched.project, branchId: 'child', at: { year: 10 },
            kind: 'facility', entityId: 'facility-1', eventId: 'event-remove',
        });

        expect(replayWorldContent(resolveVisibleBranchEvents(removed.project, 'root'), { year: 10 }).facilities).toHaveLength(1);
        expect(replayWorldContent(resolveVisibleBranchEvents(removed.project, 'child'), { year: 10 }).facilities).toHaveLength(0);
    });
});
