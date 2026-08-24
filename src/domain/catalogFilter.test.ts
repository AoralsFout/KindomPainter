import { describe, expect, it } from 'vitest';
import { countryMatchesQuery, eventMatchesQuery, normalizeCatalogQuery } from './catalogFilter';
import type { Country, TimelineEvent } from './model';

const country: Country = {
    id: 'country:1', name: '旧国名', initialName: '初始王国', color: '#0072B2', notes: '北境贸易中心',
};
const event: TimelineEvent = {
    id: 'event:1', at: { year: 120 }, order: 0, title: '北境扩张', description: '取得山口',
    tags: ['领土', '战争'], relatedCountryIds: ['country:1'], changes: [],
};

describe('catalog filters', () => {
    it('normalizes surrounding whitespace and case', () => {
        expect(normalizeCatalogQuery('  Trade ')).toBe('trade');
    });

    it('finds countries by current name, historical identity, or notes', () => {
        expect(countryMatchesQuery(country, '北境联邦', '联邦')).toBe(true);
        expect(countryMatchesQuery(country, '北境联邦', '初始')).toBe(true);
        expect(countryMatchesQuery(country, '北境联邦', '贸易')).toBe(true);
        expect(countryMatchesQuery(country, '北境联邦', '南海')).toBe(false);
    });

    it('finds events by title, description, tag, or year', () => {
        for (const query of ['扩张', '山口', '战争', '120']) expect(eventMatchesQuery(event, query)).toBe(true);
        expect(eventMatchesQuery(event, '和平')).toBe(false);
    });
});
