import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useEditorStore } from './editor';

describe('editor store', () => {
    beforeEach(() => {
        setActivePinia(createPinia());
    });

    it('starts in non-mutating browse mode', () => {
        const store = useEditorStore();
        expect(store.activeTool).toBe('cursor');
        expect(store.facility.size).toBe(0.1);
        expect(store.arrow.textSize).toBe('0.1');
        expect(store.arrow.textPlacement).toBe('floating');
    });

    it('selects the territory tool without country brush parameters', () => {
        const store = useEditorStore();

        store.selectTool('country');

        expect(store.activeTool).toBe('country');
        expect(store).not.toHaveProperty('country');
        expect(store).not.toHaveProperty('selection');
    });

    it('keeps terrain mesh quality as display-only editor state', () => {
        const store = useEditorStore();

        expect(store.terrainMeshQuality).toBe('low');
        store.setTerrainMeshQuality('high');
        expect(store.terrainMeshQuality).toBe('high');
    });

    it('opens right-side settings without changing the active map tool', () => {
        const store = useEditorStore();

        store.openRightPanelTab('terrain');

        expect(store.rightPanelTab).toBe('terrain');
        expect(store.activeTool).toBe('cursor');
    });

    it('keeps terrain pick debugging disabled by default', () => {
        const store = useEditorStore();

        expect(store.terrainPickDebugEnabled).toBe(false);
        store.setTerrainPickDebugEnabled(true);
        expect(store.terrainPickDebugEnabled).toBe(true);
    });

    it('collapses side panels independently as session-only state', () => {
        const store = useEditorStore();
        expect(store.leftPanelCollapsed).toBe(false);
        expect(store.rightPanelCollapsed).toBe(false);
        store.toggleLeftPanel();
        expect(store.leftPanelCollapsed).toBe(true);
        expect(store.rightPanelCollapsed).toBe(false);
        store.toggleRightPanel();
        expect(store.rightPanelCollapsed).toBe(true);
    });

    it('controls map layers and legend as session-only display state', () => {
        const store = useEditorStore();
        expect(Object.values(store.mapLayerVisibility).every(Boolean)).toBe(true);
        expect(store.mapLegendVisible).toBe(true);
        expect(store.countryLabelDensity).toBe('standard');
        expect(store.shortcutHelpOpen).toBe(false);

        store.setMapLayerVisible('paths', false);
        store.setMapLegendVisible(false);
        store.setCountryLabelDensity('low');

        expect(store.mapLayerVisibility.paths).toBe(false);
        expect(store.mapLayerVisibility.facilities).toBe(true);
        expect(store.mapLegendVisible).toBe(false);
        expect(store.countryLabelDensity).toBe('low');
        store.setShortcutHelpOpen(true);
        expect(store.shortcutHelpOpen).toBe(true);
        store.setOnboardingOpen(true);
        expect(store.onboardingOpen).toBe(true);
    });
});
