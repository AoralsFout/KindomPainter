import { decodeWorldProject, encodeWorldProject, WorldProjectCodecError } from './codec';
import type { WorldProject } from './model';

export interface ProjectFilePayload { readonly fileName: string; readonly content: string; }

export function createProjectFile(project: WorldProject): ProjectFilePayload {
    const base = project.name.normalize('NFKC').trim().replace(/[\\/:*?"<>|\u0000-\u001f]+/gu, '-').replace(/\s+/gu, '-').slice(0, 80) || 'kingdom-project';
    return Object.freeze({ fileName: `${base}.kingdom.json`, content: encodeWorldProject(project) });
}

export function importProjectFile(content: string): WorldProject { return decodeWorldProject(content); }

export function projectFileErrorMessage(error: unknown): string {
    if (error instanceof WorldProjectCodecError) {
        const first = error.issues[0];
        return first ? `${error.message}：${first.path} ${first.message}` : error.message;
    }
    return error instanceof Error ? error.message : '无法读取项目文件';
}
