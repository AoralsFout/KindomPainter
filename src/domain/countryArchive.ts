import { validateWorldProject, WorldProjectCodecError } from './codec';
import { canArchiveCountry } from './identity';
import type { EntityId, WorldProject } from './model';

/**
 * 可恢复地调整国家目录状态。国家实体和全部事件引用始终保留，因而不会改变历史回放。
 */
export function setCountryArchived(
    project: WorldProject,
    countryId: EntityId,
    archived: boolean,
): WorldProject {
    if (!canArchiveCountry(countryId)) throw new TypeError('无主之地不能归档');
    const countryIndex = project.countries.findIndex((country) => country.id === countryId);
    if (countryIndex < 0) throw new Error(`国家不存在：${countryId}`);
    const current = project.countries[countryIndex]!;
    if ((current.archived === true) === archived) return project;

    const updated = { ...current, ...(archived ? { archived: true as const } : {}) };
    if (!archived) delete updated.archived;
    const nextProject: WorldProject = {
        ...project,
        countries: project.countries.map((country, index) => (
            index === countryIndex ? updated : country
        )),
    };
    const validation = validateWorldProject(nextProject);
    if (!validation.valid) {
        throw new WorldProjectCodecError(
            'invalid-project',
            archived ? '无法归档国家' : '无法恢复国家',
            validation.issues,
        );
    }
    return validation.project;
}
