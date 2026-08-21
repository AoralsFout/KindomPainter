/// <reference types="vite/client" />

// 让 TypeScript（vue-tsc 的 TS 编译步骤）能解析 .ts 文件中对 `.vue` 组件的导入。
// 组件内部的真实 props/emits 类型仍由 vue-tsc 的语言插件在 SFC 中推断。
declare module '*.vue' {
    import type { DefineComponent } from 'vue';
    const component: DefineComponent<Record<string, never>, Record<string, never>, unknown>;
    export default component;
}
