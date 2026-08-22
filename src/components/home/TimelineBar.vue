<script setup lang="ts">
import { computed } from 'vue';
import { storeToRefs } from 'pinia';
import { sortTimelineEvents, timelineEditingBounds } from '@/domain/timeline';
import { useProjectStore } from '@/stores/project';

const projectStore = useProjectStore();
const { activeBranch, currentDate, currentEventId, isTimelinePlaying, playbackSpeed } = storeToRefs(projectStore);
const events = computed(() => sortTimelineEvents(activeBranch.value?.events ?? []));
const editingBounds = computed(() => timelineEditingBounds(events.value, currentDate.value));
const minimumYear = computed(() => editingBounds.value.minimumYear);
const maximumYear = computed(() => editingBounds.value.maximumYear);
const currentLabel = computed(() => {
    const event = events.value.find((item) => item.id === currentEventId.value);
    return event ? `${event.at.year} 年 · ${event.title}` : `${currentDate.value.year} 年末`;
});

function updateYear(event: Event): void {
    projectStore.pauseTimeline();
    projectStore.setCurrentDate({ year: Number((event.target as HTMLInputElement).value) });
}

function selectEvent(event: Event): void {
    projectStore.pauseTimeline();
    const eventId = (event.target as HTMLSelectElement).value;
    if (eventId) projectStore.jumpToEvent(eventId);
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
</script>

<template>
    <section class="timeline-bar panel" aria-label="历史时间线">
        <button type="button" class="step-btn play-btn" :title="isTimelinePlaying ? '暂停' : '播放'" @click="togglePlayback">{{ isTimelinePlaying ? 'Ⅱ' : '▶' }}</button>
        <button type="button" class="step-btn" title="上一个事件" @click="step(-1)">◀</button>
        <div class="timeline-main">
            <div class="timeline-heading">
                <strong>{{ currentLabel }}</strong>
                <span>{{ events.length }} 个事件</span>
            </div>
            <input :value="currentDate.year" type="range" :min="minimumYear" :max="maximumYear" step="1" aria-label="当前年份" @input="updateYear" />
        </div>
        <button type="button" class="step-btn" title="下一个事件" @click="step(1)">▶</button>
        <select :value="playbackSpeed" aria-label="播放速度" @change="updateSpeed">
            <option :value="0.5">0.5×</option><option :value="1">1×</option><option :value="2">2×</option><option :value="4">4×</option>
        </select>
        <select :value="currentEventId ?? ''" aria-label="跳转到事件" @change="selectEvent">
            <option value="">选择事件…</option>
            <option v-for="event in events" :key="event.id" :value="event.id">{{ event.at.year }} · {{ event.revision ? '[修订] ' : '' }}{{ event.title }}</option>
        </select>
    </section>
</template>

<style scoped>
.timeline-bar { position: fixed; bottom: 4.7vw; left: 50%; z-index: 20; display: grid; grid-template-columns: auto auto minmax(18rem, 32rem) auto auto 12rem; gap: .55rem; align-items: center; padding: .5rem .65rem; border-radius: .65rem; box-shadow: 0 .4rem 1rem rgb(15 23 42 / 16%); transform: translateX(-50%); pointer-events: auto; }
.timeline-main { display: flex; flex-direction: column; gap: .15rem; }
.timeline-heading { display: flex; justify-content: space-between; gap: 1rem; color: #374151; font-size: .7rem; }
.timeline-heading span { color: #7b8492; }
.timeline-main input { width: 100%; accent-color: #3f6fd8; }
.step-btn { width: 2rem; height: 2rem; border: 1px solid #cbd5e1; border-radius: .4rem; color: #315cae; background: #fff; cursor: pointer; }
.play-btn { color: #fff; border-color: #3f6fd8; background: #3f6fd8; }
.timeline-bar select { min-width: 0; border: 1px solid #cbd5e1; border-radius: .4rem; padding: .4rem; color: #374151; background: #fff; font-size: .7rem; }
</style>
