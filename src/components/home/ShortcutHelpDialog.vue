<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { EDITOR_SHORTCUT_GROUPS } from '@/domain/keyboardShortcuts';
import { useEditorStore } from '@/stores/editor';

const editorStore = useEditorStore();
const { shortcutHelpOpen } = storeToRefs(editorStore);
const closeButton = ref<HTMLButtonElement | null>(null);

watch(shortcutHelpOpen, async (open) => {
    if (!open) return;
    await nextTick();
    closeButton.value?.focus();
});
</script>

<template>
    <Teleport to="body">
        <div v-if="shortcutHelpOpen" class="shortcut-backdrop" @click.self="editorStore.setShortcutHelpOpen(false)">
            <section class="shortcut-dialog" role="dialog" aria-modal="true" aria-labelledby="shortcut-help-title">
                <header>
                    <div><span>键盘与鼠标</span><h2 id="shortcut-help-title">快捷键帮助</h2></div>
                    <button ref="closeButton" type="button" aria-label="关闭快捷键帮助" @click="editorStore.setShortcutHelpOpen(false)">×</button>
                </header>
                <p class="conflict-note">在输入框、下拉框、文本区域或输入法组合期间，地图与时间线快捷键不会触发。</p>
                <div class="shortcut-grid">
                    <section v-for="group in EDITOR_SHORTCUT_GROUPS" :key="group.label">
                        <h3>{{ group.label }}</h3>
                        <dl>
                            <template v-for="shortcut in group.shortcuts" :key="shortcut.keys">
                                <dt><kbd>{{ shortcut.keys }}</kbd></dt><dd>{{ shortcut.action }}</dd>
                            </template>
                        </dl>
                    </section>
                </div>
            </section>
        </div>
    </Teleport>
</template>

<style scoped>
.shortcut-backdrop { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; padding: 1.5rem; background: rgb(15 23 42 / 48%); backdrop-filter: blur(.25rem); }
.shortcut-dialog { width: min(44rem, calc(100vw - 3rem)); max-height: calc(100vh - 3rem); overflow: auto; box-sizing: border-box; padding: 1.25rem; border: 1px solid rgb(148 163 184 / 50%); border-radius: .9rem; color: #1f2937; background: #f8fafc; box-shadow: 0 1.5rem 4rem rgb(15 23 42 / 32%); }
.shortcut-dialog header { display: flex; justify-content: space-between; align-items: flex-start; }
.shortcut-dialog header span { color: #3f6fd8; font-size: .72rem; font-weight: 700; letter-spacing: .08em; }
.shortcut-dialog h2 { margin: .15rem 0 0; font-size: 1.25rem; }
.shortcut-dialog header button { width: 2rem; height: 2rem; border: 1px solid #cbd5e1; border-radius: .45rem; color: #475569; background: #fff; font-size: 1.15rem; cursor: pointer; }
.conflict-note { margin: .85rem 0 1rem; padding: .65rem .75rem; border-radius: .55rem; color: #49617f; background: #eaf0fb; font-size: .74rem; line-height: 1.5; }
.shortcut-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .75rem; }
.shortcut-grid section { padding: .75rem; border: 1px solid #e2e8f0; border-radius: .65rem; background: #fff; }
.shortcut-grid h3 { margin: 0 0 .55rem; color: #315cae; font-size: .78rem; }
.shortcut-grid dl { display: grid; grid-template-columns: minmax(7rem, auto) 1fr; gap: .42rem .65rem; margin: 0; align-items: center; }
.shortcut-grid dt, .shortcut-grid dd { margin: 0; font-size: .7rem; }
.shortcut-grid dd { color: #64748b; }
kbd { display: inline-block; padding: .18rem .38rem; border: 1px solid #cbd5e1; border-bottom-width: 2px; border-radius: .3rem; color: #334155; background: #f8fafc; font: 600 .66rem/1.2 ui-monospace, monospace; }
@media (max-width: 700px) { .shortcut-grid { grid-template-columns: 1fr; } }
</style>
