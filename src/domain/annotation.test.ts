import { describe, expect, it } from 'vitest';
import { createEmptyWorldProject } from './project';
import { appendWorldAnnotation } from './annotation';
import { replayWorldContent } from './contentReplay';

describe('appendWorldAnnotation', () => {
    it('replays text and later edits as immutable upsert events', () => {
        const empty = createEmptyWorldProject({ id: 'annotation-project', rootBranchId: 'root' });
        const first = appendWorldAnnotation({ project: empty, branchId: 'root', at: { year: 2 }, annotationId: 'note-1', eventId: 'event-1', annotation: { kind: 'text', text: '旧都', size: 1.8, placement: 'floating', position: { u: 0.2, v: 0.3 } } });
        const edited = appendWorldAnnotation({ project: first.project, branchId: 'root', at: { year: 8 }, annotationId: 'note-1', eventId: 'event-2', annotation: { kind: 'text', text: '新都', size: 0.2, placement: 'ground', position: { u: 0.2, v: 0.3 } } });
        expect(replayWorldContent(edited.project.branches[0]!.events, { year: 2 }).annotations[0]).toMatchObject({ text: '旧都', size: 1.8, placement: 'floating' });
        expect(replayWorldContent(edited.project.branches[0]!.events, { year: 8 }).annotations[0]).toMatchObject({ text: '新都', size: 0.2, placement: 'ground' });
        expect(edited.project.branches[0]!.events).toHaveLength(2);
    });

    it('defaults text to 0.1x floating and accepts arbitrary positive finite sizes', () => {
        const project = createEmptyWorldProject({ rootBranchId: 'root' });
        const base = { project, branchId: 'root', at: { year: 0 } };
        const created = appendWorldAnnotation({ ...base, annotation: { kind: 'text', text: '默认', position: { u: 0.2, v: 0.3 } } });
        expect(created.annotation).toMatchObject({ size: 0.1, placement: 'floating' });
        expect(appendWorldAnnotation({ ...base, annotation: { kind: 'text', text: '巨大', size: 100, placement: 'ground', position: { u: 0.2, v: 0.3 } } }).annotation).toMatchObject({ size: 100, placement: 'ground' });
    });

    it('validates required text and arrow geometry', () => {
        const project = createEmptyWorldProject({ rootBranchId: 'root' });
        const base = { project, branchId: 'root', at: { year: 0 } };
        expect(() => appendWorldAnnotation({ ...base, annotation: { kind: 'text', text: ' ', position: { u: 0.2, v: 0.3 } } })).toThrow('不能为空');
        expect(() => appendWorldAnnotation({ ...base, annotation: { kind: 'arrow', points: [{ u: 0.2, v: 0.3 }, { u: 0.2, v: 0.3 }] } })).toThrow('两个不同落点');
        expect(() => appendWorldAnnotation({ ...base, annotation: { kind: 'text', text: '零', size: 0, position: { u: 0.2, v: 0.3 } } })).toThrow('大于 0');
        expect(() => appendWorldAnnotation({ ...base, annotation: { kind: 'text', text: '负数', size: -1, position: { u: 0.2, v: 0.3 } } })).toThrow('大于 0');
        expect(() => appendWorldAnnotation({ ...base, annotation: { kind: 'text', text: '无穷', size: Number.POSITIVE_INFINITY, position: { u: 0.2, v: 0.3 } } })).toThrow('有限数值');
    });
});
