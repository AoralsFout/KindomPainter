import { describe, expect, it } from 'vitest';
import { createEmptyWorldProject } from './project';
import { createProjectFile, importProjectFile, projectFileErrorMessage } from './projectFile';

describe('project file', () => {
    it('round trips the project and creates a safe filename', () => {
        const project = createEmptyWorldProject({ id: 'file-project', name: '北境 / 新世界' });
        const file = createProjectFile(project);
        expect(file.fileName).toBe('北境---新世界.kingdom.json');
        expect(importProjectFile(file.content)).toEqual(project);
    });

    it('reports invalid JSON without producing a replacement project', () => {
        expect(() => importProjectFile('{broken')).toThrow('文件不是有效的 JSON');
        try { importProjectFile('{broken'); } catch (error) { expect(projectFileErrorMessage(error)).toContain('有效的 JSON'); }
    });
});
