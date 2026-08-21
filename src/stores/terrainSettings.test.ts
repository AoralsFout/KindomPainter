import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { makeEmptyProjectFixture } from '@/domain/testing/projectFixtures';
import { useProjectStore } from './project';
import { useTerrainSettingsStore } from './terrainSettings';

describe('terrain settings preview flow', () => {
    beforeEach(() => {
        setActivePinia(createPinia());
    });

    it('previews a cloned draft without changing confirmed project data', () => {
        const projectStore = useProjectStore();
        const settings = useTerrainSettingsStore();
        settings.beginPreview();
        settings.updateDraft({ ...settings.effectiveTerrain, seed: 'preview-seed' });

        expect(settings.isPreviewing).toBe(true);
        expect(settings.hasChanges).toBe(true);
        expect(settings.effectiveTerrain.seed).toBe('preview-seed');
        expect(projectStore.project.terrain.seed).not.toBe('preview-seed');
        expect(settings.draft?.land).not.toBe(projectStore.project.terrain.land);
    });

    it('discards a preview and restores the confirmed scene input', () => {
        const projectStore = useProjectStore();
        const settings = useTerrainSettingsStore();
        const confirmedSeed = projectStore.project.terrain.seed;
        settings.beginPreview();
        settings.updateDraft({ ...settings.effectiveTerrain, seed: 'discard-me' });

        settings.discardPreview();

        expect(settings.isPreviewing).toBe(false);
        expect(settings.effectiveTerrain.seed).toBe(confirmedSeed);
    });

    it('applies directly when the world has no authored content', () => {
        const projectStore = useProjectStore();
        const settings = useTerrainSettingsStore();
        settings.beginPreview();
        settings.updateDraft({ ...settings.effectiveTerrain, seed: 'accepted' });

        expect(settings.applyPreview()).toEqual({ status: 'applied' });
        expect(projectStore.project.terrain.seed).toBe('accepted');
        expect(settings.isPreviewing).toBe(false);
    });

    it('requires an explicit decision before changing a world with content', () => {
        const projectStore = useProjectStore();
        projectStore.replaceProject(makeEmptyProjectFixture({
            countries: [{ id: 'country:arda', name: '阿尔达', color: '#0072B2' }],
        }));
        const settings = useTerrainSettingsStore();
        const confirmedSeed = projectStore.project.terrain.seed;
        settings.beginPreview();
        settings.updateDraft({ ...settings.effectiveTerrain, seed: 'protected' });

        expect(settings.applyPreview()).toEqual({ status: 'requires-history-decision' });
        expect(projectStore.project.terrain.seed).toBe(confirmedSeed);
        expect(settings.isPreviewing).toBe(true);
    });

    it('can explicitly create a clean world from a protected preview', () => {
        const projectStore = useProjectStore();
        projectStore.replaceProject(makeEmptyProjectFixture({
            countries: [{ id: 'country:arda', name: '阿尔达', color: '#0072B2' }],
        }));
        const previousProjectId = projectStore.project.id;
        const settings = useTerrainSettingsStore();
        settings.beginPreview();
        settings.updateDraft({ ...settings.effectiveTerrain, seed: 'new-world-seed' });

        settings.applyPreviewToNewWorld();

        expect(projectStore.project.id).not.toBe(previousProjectId);
        expect(projectStore.project.terrain.seed).toBe('new-world-seed');
        expect(projectStore.project.countries).toEqual([]);
        expect(projectStore.project.branches[0]?.events).toEqual([]);
    });

    it('can explicitly retain history for later land-mask reprojection', () => {
        const projectStore = useProjectStore();
        projectStore.replaceProject(makeEmptyProjectFixture({
            countries: [{ id: 'country:arda', name: '阿尔达', color: '#0072B2' }],
        }));
        const settings = useTerrainSettingsStore();
        settings.beginPreview();
        settings.updateDraft({ ...settings.effectiveTerrain, seed: 'reprojected' });

        settings.applyPreviewWithHistoryReprojection();

        expect(projectStore.project.terrain.seed).toBe('reprojected');
        expect(projectStore.project.countries).toHaveLength(1);
        expect(settings.isPreviewing).toBe(false);
    });

    it('rejects invalid drafts without replacing the previous preview', () => {
        const settings = useTerrainSettingsStore();
        settings.beginPreview();
        const previous = settings.effectiveTerrain;

        expect(() => settings.updateDraft({ ...previous, seaLevel: 2 })).toThrow(
            '地形预览参数无效',
        );
        expect(settings.effectiveTerrain).toEqual(previous);
    });
});
