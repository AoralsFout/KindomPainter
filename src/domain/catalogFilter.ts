import type { Country, TimelineEvent } from './model';

export function normalizeCatalogQuery(query: string): string {
    return query.trim().toLocaleLowerCase('zh-CN');
}

function includesQuery(values: readonly (string | undefined)[], query: string): boolean {
    const normalized = normalizeCatalogQuery(query);
    if (!normalized) return true;
    return values.some((value) => value?.toLocaleLowerCase('zh-CN').includes(normalized));
}

export function countryMatchesQuery(country: Country, displayName: string, query: string): boolean {
    return includesQuery([displayName, country.name, country.initialName, country.notes], query);
}

export function eventMatchesQuery(event: TimelineEvent, query: string): boolean {
    return includesQuery([
        event.title,
        event.description,
        event.tags.join(' '),
        String(event.at.year),
    ], query);
}
