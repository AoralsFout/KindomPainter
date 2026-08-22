import { shallowRef } from 'vue';
import { defineStore } from 'pinia';
import { normalizeTerritoryPreviewColor } from '@/territory/preview';
import type { NewCountryCandidateResult } from '@/territory/newCountryCandidate';
import type { TerritoryOverlayCandidateResult } from '@/territory/overlayCandidate';

export type ValidNewCountryCandidate = Extract<
    NewCountryCandidateResult,
    { readonly status: 'valid' }
>;

export type ValidTerritoryOverlayCandidate = Extract<
    TerritoryOverlayCandidateResult,
    { readonly status: 'valid' }
>;

export type TerritoryPreviewCandidate = ValidNewCountryCandidate | ValidTerritoryOverlayCandidate;

export interface ActiveTerritoryPreview {
    readonly candidate: TerritoryPreviewCandidate;
    readonly targetColor: string;
    readonly sourceTerrainKey: string;
}

/**
 * 预览属于编辑会话，不进入项目文件。确认前不创建国家或事件，取消只丢弃引用。
 */
export const useTerritoryPreviewStore = defineStore('territory-preview', () => {
    const activePreview = shallowRef<ActiveTerritoryPreview | null>(null);

    function showCandidatePreview(
        candidate: TerritoryPreviewCandidate,
        targetColor: string,
        sourceTerrainKey: string,
    ): void {
        if (sourceTerrainKey.length === 0) throw new TypeError('领土预览缺少来源地形键');
        activePreview.value = Object.freeze({
            candidate,
            targetColor: normalizeTerritoryPreviewColor(targetColor),
            sourceTerrainKey,
        });
    }

    function cancelCandidatePreview(): void {
        activePreview.value = null;
    }

    return {
        activePreview,
        showCandidatePreview,
        cancelCandidatePreview,
    };
});
