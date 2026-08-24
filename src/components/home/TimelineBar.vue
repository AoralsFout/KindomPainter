<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { sortTimelineEvents, timelineEditingBounds } from '@/domain/timeline';
import { useProjectStore } from '@/stores/project';
import { useEditorStore } from '@/stores/editor';

const projectStore = useProjectStore();
const editorStore = useEditorStore();
const { visibleEvents, currentDate, currentEventId, isTimelinePlaying, playbackSpeed } = storeToRefs(projectStore);
const events = computed(() => sortTimelineEvents(visibleEvents.value));
const maximumYear = computed(() => timelineEditingBounds(events.value, currentDate.value).maximumYear);
const pixelsPerYear = ref<4 | 8 | 16>(8);
const scrollRef = ref<HTMLElement | null>(null);
const trackWidth = computed(() => Math.max(720, (maximumYear.value + 1) * pixelsPerYear.value));
const currentLabel = computed(() => {
    const event = events.value.find((item) => item.id === currentEventId.value);
    return event ? `${event.at.year} 年 · ${event.title}` : `${currentDate.value.year} 年末`;
});
const labelStep = computed(() => {
    const desired = Math.max(1, Math.ceil(56 / pixelsPerYear.value), Math.ceil(maximumYear.value / 800));
    const magnitude = 10 ** Math.floor(Math.log10(desired));
    const normalized = desired / magnitude;
    return (normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10) * magnitude;
});
const tickYears = computed(() => {
    const result: number[] = [];
    for (let year = 0; year <= maximumYear.value; year += labelStep.value) result.push(year);
    return result;
});

function setYear(year: number): void {
    projectStore.pauseTimeline();
    projectStore.setCurrentDate({ year: Math.max(0, Math.round(year)) });
}

function selectTrack(event: MouseEvent): void {
    const target = event.currentTarget as HTMLElement;
    setYear((event.clientX - target.getBoundingClientRect().left) / pixelsPerYear.value);
}

function step(direction: -1 | 1): void {
    projectStore.pauseTimeline();
    projectStore.stepTimeline(direction);
}

function togglePlayback(): void {
    if (isTimelinePlaying.value) projectStore.pauseTimeline();
    else projectStore.playTimeline();
}

function updateSpeed(event: Event): void {
    projectStore.setPlaybackSpeed(Number((event.target as HTMLSelectElement).value) as 0.5 | 1 | 2 | 4);
}

function updateScale(event: Event): void {
    pixelsPerYear.value = Number((event.target as HTMLSelectElement).value) as 4 | 8 | 16;
}

watch([currentDate, pixelsPerYear], async () => {
    await nextTick();
    const viewport = scrollRef.value;
    if (!viewport) return;
    const x = currentDate.value.year * pixelsPerYear.value;
    if (x < viewport.scrollLeft + 40) viewport.scrollLeft = Math.max(0, x - 80);
    else if (x > viewport.scrollLeft + viewport.clientWidth - 40) viewport.scrollLeft = x - viewport.clientWidth + 80;
});
</script>

<template>
    <section class="timeline-bar panel" :class="{ 'left-expanded': !editorStore.leftPanelCollapsed, 'right-expanded': !editorStore.rightPanelCollapsed }" aria-label="历史时间线">
        <div class="timeline-controls">
            <button type="button" class="step-btn play-btn" :title="isTimelinePlaying ? '暂停' : '播放'" @click="togglePlayback">{{ isTimelinePlaying ? 'Ⅱ' : '▶' }}</button>
            <button type="button" class="step-btn" title="上一个事件" @click="step(-1)">◀</button>
            <strong>{{ currentLabel }}</strong>
            <button type="button" class="step-btn" title="下一个事件" @click="step(1)">▶</button>
            <label>速度<select :value="playbackSpeed" aria-label="播放速度" @change="updateSpeed"><option :value="0.5">0.5×</option><option :value="1">1×</option><option :value="2">2×</option><option :value="4">4×</option></select></label>
            <label>刻度<select :value="pixelsPerYear" aria-label="时间线刻度" @change="updateScale"><option :value="4">疏</option><option :value="8">标准</option><option :value="16">密</option></select></label>
        </div>
        <div ref="scrollRef" class="timeline-scroll">
            <div class="timeline-track" :style="{ width: `${trackWidth}px`, '--year-width': `${pixelsPerYear}px` }" @click="selectTrack">
                <span v-for="year in tickYears" :key="year" class="year-tick" :style="{ left: `${year * pixelsPerYear}px` }"><i></i><b>{{ year }}</b></span>
                <button v-for="event in events.filter((item) => item.at.year >= 0)" :key="event.id" type="button" class="event-marker" :class="{ active: event.id === currentEventId }" :style="{ left: `${event.at.year * pixelsPerYear}px` }" :title="`${event.at.year} 年 · ${event.title}`" @click.stop="projectStore.pauseTimeline(); projectStore.jumpToEvent(event.id)"></button>
                <span class="playhead" :style="{ left: `${currentDate.year * pixelsPerYear}px` }"></span>
            </div>
        </div>
    </section>
</template>

<style scoped>
.timeline-bar { position: fixed; right: 2vw; bottom: calc(var(--toolbar-height) + .2rem); left: 2vw; z-index: 20; display: flex; flex-direction: column; gap: .35rem; padding: .45rem .6rem; border-radius: .65rem; box-shadow: 0 .4rem 1rem rgb(15 23 42 / 16%); pointer-events: auto; transition: left .24s cubic-bezier(.4, 0, .2, 1), right .24s cubic-bezier(.4, 0, .2, 1); }
.timeline-bar.left-expanded { left: calc(var(--side-panel-width) + 2vw); }
.timeline-bar.right-expanded { right: calc(var(--side-panel-width) + 2vw); }
.timeline-controls { display: flex; gap: .45rem; align-items: center; min-width: 0; color: #374151; font-size: .68rem; }
.timeline-controls strong { overflow: hidden; flex: 1; text-overflow: ellipsis; white-space: nowrap; }
.timeline-controls label { display: flex; gap: .25rem; align-items: center; color: #6b7280; }
.timeline-controls select { border: 1px solid #cbd5e1; border-radius: .35rem; padding: .2rem; color: #374151; background: #fff; font-size: .66rem; }
.step-btn { width: 1.75rem; height: 1.75rem; flex: none; border: 1px solid #cbd5e1; border-radius: .4rem; color: #315cae; background: #fff; cursor: pointer; }
.play-btn { color: #fff; border-color: #3f6fd8; background: #3f6fd8; }
.timeline-scroll { overflow-x: auto; overflow-y: hidden; height: 2.3rem; border: 1px solid #d6dbe3; border-radius: .35rem; background: #f8fafc; scrollbar-width: thin; }
.timeline-track { position: relative; height: 100%; min-width: 100%; cursor: pointer; background-image: repeating-linear-gradient(to right, transparent 0 calc(var(--year-width) - 1px), rgb(100 116 139 / 18%) calc(var(--year-width) - 1px) var(--year-width)); }
.year-tick { position: absolute; top: 0; height: 100%; color: #64748b; font-size: .58rem; pointer-events: none; }
.year-tick i { display: block; width: 1px; height: .65rem; background: #64748b; }
.year-tick b { position: absolute; top: .68rem; left: .18rem; font-weight: 500; }
.event-marker { position: absolute; top: .15rem; z-index: 2; width: .55rem; height: .55rem; padding: 0; border: 2px solid #fff; border-radius: 50%; background: #d55e00; box-shadow: 0 0 0 1px #b64f08; transform: translateX(-50%); cursor: pointer; }
.event-marker.active { background: #fbbf24; box-shadow: 0 0 0 2px #8a5d00; }
.playhead { position: absolute; top: 0; bottom: 0; z-index: 1; width: 2px; background: #3f6fd8; transform: translateX(-1px); pointer-events: none; }
</style>
