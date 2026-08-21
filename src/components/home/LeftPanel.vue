<script setup lang="ts">
import { computed } from 'vue';
import { useEditorStore } from '@/stores/editor';
import type { VirtualCountry } from '@/types/editor';

const store = useEditorStore();
const country = computed<VirtualCountry | null>(() => store.selection?.country ?? null);

const BARS = [
    { key: 'stability', label: '稳定度', color: '#3fae8f' },
    { key: 'economy', label: '经济', color: '#3f6fd8' },
    { key: 'military', label: '军力', color: '#d9534f' },
] as const;
</script>

<template>
    <aside class="left-panel panel">
        <header class="panel-header">
            <h2>选中对象</h2>
            <button v-if="country" class="ghost-btn" @click="store.clearSelection()">清除</button>
        </header>

        <div v-if="!country" class="empty-tip">
            <p class="tip-main">未选中对象</p>
            <p class="tip-sub">点击地图上的国家查看信息<br />(拾取功能尚未实现)</p>
        </div>

        <template v-else>
            <span class="object-kind">国家</span>

            <section class="country-card">
                <div class="country-head">
                    <span class="flag-dot" :style="{ background: country.color }"></span>
                    <h3 class="country-name">{{ country.name }}</h3>
                </div>

                <dl class="country-fields">
                    <div class="field">
                        <dt>首都</dt>
                        <dd>{{ country.capital }}</dd>
                    </div>
                    <div class="field">
                        <dt>人口</dt>
                        <dd>{{ country.population.toLocaleString() }} 万</dd>
                    </div>
                    <div class="field">
                        <dt>面积</dt>
                        <dd>{{ country.area.toLocaleString() }} 万 km²</dd>
                    </div>
                    <div class="field">
                        <dt>主要城市</dt>
                        <dd>{{ country.cities }} 座</dd>
                    </div>
                    <div class="field">
                        <dt>主要地形</dt>
                        <dd>{{ country.terrain }}</dd>
                    </div>
                </dl>

                <div class="country-bars">
                    <div v-for="bar in BARS" :key="bar.key" class="bar-row">
                        <span class="bar-label">{{ bar.label }}</span>
                        <div class="bar-track">
                            <i class="bar-fill" :style="{ width: `${country[bar.key]}%`, background: bar.color }"></i>
                        </div>
                        <b class="bar-value">{{ country[bar.key] }}</b>
                    </div>
                </div>
            </section>

            <button class="primary-btn" @click="store.selectVirtualCountry()">切换虚拟国家</button>
        </template>
    </aside>
</template>

<style scoped>
.left-panel {
    display: flex;
    flex-direction: column;
    gap: 0.8vw;
    padding: 1vw;
    overflow-y: auto;
}

.object-kind {
    align-self: flex-start;
    font-size: 0.65vw;
    color: #3f6fd8;
    border: 1px solid rgba(63, 111, 216, 0.4);
    background: rgba(63, 111, 216, 0.08);
    border-radius: 0.3vw;
    padding: 0.1vw 0.5vw;
}

.country-card {
    display: flex;
    flex-direction: column;
    gap: 0.7vw;
    background: #ffffff;
    border: 1px solid rgba(0, 0, 0, 0.08);
    border-radius: 0.6vw;
    padding: 0.8vw;
}

.country-head {
    display: flex;
    align-items: center;
    gap: 0.6vw;
}

.flag-dot {
    width: 1.1vw;
    height: 1.1vw;
    border-radius: 50%;
    box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.15);
    flex-shrink: 0;
}

.country-name {
    margin: 0;
    font-size: 1.05vw;
    color: #1f2937;
}

.country-fields {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 0.35vw;
}

.field {
    display: flex;
    justify-content: space-between;
    gap: 1vw;
    font-size: 0.75vw;
}

.field dt {
    color: #6b7280;
    flex-shrink: 0;
}

.field dd {
    margin: 0;
    color: #1f2937;
    font-weight: 500;
    text-align: right;
}

.country-bars {
    display: flex;
    flex-direction: column;
    gap: 0.4vw;
}

.bar-row {
    display: grid;
    grid-template-columns: 3.2vw 1fr 1.8vw;
    align-items: center;
    gap: 0.4vw;
    font-size: 0.7vw;
}

.bar-label {
    color: #6b7280;
}

.bar-track {
    height: 0.5vw;
    background: rgba(0, 0, 0, 0.08);
    border-radius: 0.25vw;
    overflow: hidden;
}

.bar-fill {
    display: block;
    height: 100%;
    border-radius: 0.25vw;
}

.bar-value {
    color: #1f2937;
    text-align: right;
    font-variant-numeric: tabular-nums;
}
</style>
