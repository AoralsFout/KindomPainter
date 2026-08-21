import type { WorldProject } from '../model';
import { createEmptyWorldProject } from '../project';

export function makeEmptyProjectFixture(
    overrides: Partial<WorldProject> = {},
): WorldProject {
    const base = createEmptyWorldProject({
        id: 'project:test-world',
        name: '测试世界',
        rootBranchId: 'branch:root',
    });

    return {
        ...base,
        ...overrides,
        countries: overrides.countries ? [...overrides.countries] : [],
        branches: overrides.branches
            ? overrides.branches.map((branch) => ({
                ...branch,
                events: [...branch.events],
            }))
            : base.branches.map((branch) => ({ ...branch, events: [] })),
    };
}
