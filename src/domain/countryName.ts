import type { Country } from './model';

export const MAX_COUNTRY_NAME_LENGTH = 40;

export type CountryNameValidationResult =
    | { readonly valid: true; readonly name: string }
    | {
        readonly valid: false;
        readonly reason: 'empty' | 'too-long' | 'duplicate';
        readonly message: string;
    };

/** 统一全角字符和空白，避免视觉上相同的名称绕过重名检查。 */
export function normalizeCountryName(name: string): string {
    return name.normalize('NFKC').trim().replace(/\s+/gu, ' ');
}

function comparisonKey(name: string): string {
    // 使用与设备区域设置无关的 Unicode 大小写映射，保证项目在不同机器上规则一致。
    return normalizeCountryName(name).toLowerCase();
}

export function validateNewCountryName(
    input: string,
    existingCountries: Iterable<Pick<Country, 'name'>>,
): CountryNameValidationResult {
    const name = normalizeCountryName(input);
    if (name.length === 0) {
        return Object.freeze({
            valid: false,
            reason: 'empty',
            message: '请输入国家名称',
        });
    }
    if (Array.from(name).length > MAX_COUNTRY_NAME_LENGTH) {
        return Object.freeze({
            valid: false,
            reason: 'too-long',
            message: `国家名称不能超过 ${MAX_COUNTRY_NAME_LENGTH} 个字符`,
        });
    }
    const key = comparisonKey(name);
    for (const country of existingCountries) {
        if (comparisonKey(country.name) !== key) continue;
        return Object.freeze({
            valid: false,
            reason: 'duplicate',
            message: `国家名称“${name}”已存在`,
        });
    }
    return Object.freeze({ valid: true, name });
}
