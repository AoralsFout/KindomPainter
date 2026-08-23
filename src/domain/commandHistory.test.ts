import { describe, expect, it } from 'vitest';
import { createEmptyWorldProject } from './project';
import { ProjectCommandHistory } from './commandHistory';

describe('ProjectCommandHistory', () => {
    it('undoes and redoes commands without changing the stored projects', () => {
        const before = createEmptyWorldProject({ id: 'before', rootBranchId: 'root' });
        const after = { ...before, name: '改名后' };
        const history = new ProjectCommandHistory();
        history.record({ label: '重命名', before: { project: before, activeBranchId: 'root' }, after: { project: after, activeBranchId: 'root' } });
        expect(history.undo()?.project.name).toBe(before.name);
        expect(history.redo()?.project.name).toBe('改名后');
        expect(before.name).not.toBe('改名后');
    });

    it('clears redo after a divergent command and enforces its limit', () => {
        const project = createEmptyWorldProject({ rootBranchId: 'root' });
        const history = new ProjectCommandHistory(1);
        const command = (label: string) => ({ label, before: { project, activeBranchId: 'root' }, after: { project: { ...project, name: label }, activeBranchId: 'root' } });
        history.record(command('A')); history.record(command('B'));
        expect(history.undoLabel).toBe('B');
        history.undo(); history.record(command('C'));
        expect(history.canRedo).toBe(false);
    });
});
