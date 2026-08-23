import { describe, expect, it } from 'vitest';
import { createEmptyWorldProject } from './project';
import { appendWorldAnnotation } from './annotation';
import { replayWorldContent } from './contentReplay';

describe('appendWorldAnnotation', () => {
    it('replays text and later edits as immutable upsert events', () => {
        const empty = createEmptyWorldProject({ id: 'annotation-project', rootBranchId: 'root' });
        const first = appendWorldAnnotation({ project: empty, branchId: 'root', at: { year: 2 }, annotationId: 'note-1', eventId: 'event-1', annotation: { kind: 'text', text: '旧都', size: 1.8, position: { u: 0.2, v: 0.3 } } });
        const edited = appendWorldAnnotation({ project: first.project, branchId: 'root', at: { year: 8 }, annotationId: 'note-1', eventId: 'event-2', annotation: { kind: 'text', text: '新都', position: { u: 0.2, v: 0.3 } } });
        expect(replayWorldContent(edited.project.branches[0]!.events, { year: 2 }).annotations[0]).toMatchObject({ text: '旧都' });
        expect(replayWorldContent(edited.project.branches[0]!.events, { year: 8 }).annotations[0]).toMatchObject({ text: '新都' });
        expect(edited.project.branches[0]!.events).toHaveLength(2);
    });

    it('validates required text and arrow geometry', () => {
        const project = createEmptyWorldProject({ rootBranchId: 'root' });
        const base = { project, branchId: 'root', at: { year: 0 } };
        expect(() => appendWorldAnnotation({ ...base, annotation: { kind: 'text', text: ' ', position: { u: 0.2, v: 0.3 } } })).toThrow('不能为空');
        expect(() => appendWorldAnnotation({ ...base, annotation: { kind: 'arrow', points: [{ u: 0.2, v: 0.3 }, { u: 0.2, v: 0.3 }] } })).toThrow('两个不同落点');
        expect(() => appendWorldAnnotation({ ...base, annotation: { kind: 'text', text: '过大', size: 5, position: { u: 0.2, v: 0.3 } } })).toThrow('文字大小');
    });
});
