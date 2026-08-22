import { validateWorldProject, WorldProjectCodecError } from './codec';
import { validateNewCountryName } from './countryName';
import type { EntityId, WorldProject } from './model';

export interface UpdateCountryDetailsInput {
    readonly name: string;
    readonly notes?: string;
}

/** 国家目录元数据可直接修订；历史事件标题保持提交时的原始叙事。 */
export function updateCountryDetails(
    project: WorldProject,
    countryId: EntityId,
    input: UpdateCountryDetailsInput,
): WorldProject {
    const countryIndex = project.countries.findIndex((country) => country.id === countryId);
    if (countryIndex < 0) throw new Error(`国家不存在：${countryId}`);
    const nameResult = validateNewCountryName(
        input.name,
        project.countries.filter((country) => country.id !== countryId),
    );
    if (!nameResult.valid) throw new TypeError(nameResult.message);
    const notes = input.notes?.trim();
    const current = project.countries[countryIndex]!;
    const updated = {
        ...current,
        name: nameResult.name,
        ...(notes ? { notes } : {}),
    };
    if (!notes) delete updated.notes;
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
            '无法保存国家资料',
            validation.issues,
        );
    }
    return validation.project;
}
