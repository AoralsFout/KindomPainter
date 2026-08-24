<script setup lang="ts">
import { computed } from 'vue';
import { storeToRefs } from 'pinia';
import { useEditorStore } from '@/stores/editor';
import { useProjectStore } from '@/stores/project';
import { useCountryNamesAtCursor } from '@/composables/useCountryNamesAtCursor';

const editorStore = useEditorStore();
const projectStore = useProjectStore();
const { mapLegendVisible, mapLayerVisibility } = storeToRefs(editorStore);
const { project } = storeToRefs(projectStore);
const countryNames = useCountryNamesAtCursor();
const visibleCountries = computed(() => project.value.countries.filter((country) => !country.archived));
const contentLegend = computed(() => [
    { visible: mapLayerVisibility.value.facilities, className: 'facility-symbol', label: '设施' },
    { visible: mapLayerVisibility.value.paths, className: 'path-symbol', label: '路径' },
    { visible: mapLayerVisibility.value.annotations, className: 'annotation-symbol', label: '叙事标注' },
].filter((item) => item.visible));
</script>

<template>
    <aside
        v-if="mapLegendVisible"
        class="map-legend"
        :class="{ 'right-expanded': !editorStore.rightPanelCollapsed }"
        aria-label="地图图例"
    >
        <strong>图例</strong>
        <div v-if="mapLayerVisibility.territory && visibleCountries.length" class="legend-countries">
            <span v-for="country in visibleCountries" :key="country.id" class="legend-item">
                <i class="country-symbol" :style="{ backgroundColor: country.color }"></i>
                <span>{{ countryNames.get(country.id) }}</span>
            </span>
        </div>
        <span v-for="item in contentLegend" :key="item.label" class="legend-item">
            <i :class="item.className"></i><span>{{ item.label }}</span>
        </span>
        <small v-if="!visibleCountries.length && !contentLegend.length">当前没有可见内容层</small>
    </aside>
</template>

<style scoped>
.map-legend {
    position: absolute;
    right: 1.5rem;
    bottom: 9rem;
    z-index: 12;
    display: flex;
    min-width: 8rem;
    max-width: 15rem;
    flex-direction: column;
    gap: .4rem;
    padding: .65rem .75rem;
    border: 1px solid rgb(100 116 139 / 28%);
    border-radius: .65rem;
    color: #334155;
    background: rgb(255 255 255 / 88%);
    box-shadow: 0 .35rem 1rem rgb(15 23 42 / 14%);
    backdrop-filter: blur(.45rem);
    pointer-events: none;
    transition: right .24s cubic-bezier(.4, 0, .2, 1);
}
.map-legend.right-expanded { right: calc(var(--side-panel-width) + 1.5rem); }
.map-legend > strong { font-size: .72rem; }
.map-legend small { color: #64748b; font-size: .64rem; }
.legend-countries { display: flex; max-height: 7rem; flex-direction: column; gap: .3rem; overflow: hidden; }
.legend-item { display: flex; min-width: 0; gap: .45rem; align-items: center; font-size: .66rem; }
.legend-item span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.legend-item i { display: inline-block; width: .75rem; height: .75rem; flex: none; }
.country-symbol, .facility-symbol { border-radius: 50%; box-shadow: inset 0 0 0 1px rgb(15 23 42 / 24%); }
.facility-symbol { background: #8b5cf6; }
.path-symbol { height: .18rem !important; border-radius: 999px; background: #f0a33b; }
.annotation-symbol { background: #ef5b47; clip-path: polygon(0 35%, 58% 35%, 58% 0, 100% 50%, 58% 100%, 58% 65%, 0 65%); }
</style>
