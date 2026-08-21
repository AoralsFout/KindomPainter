# Kingdom Painter

一个在程序化生成的三维地图上进行绘画与标注的浏览器应用。

## 代码结构

- `src/terrain`：种子噪声、地形高度生成和海拔配色，均不依赖 UI 或 Three.js。
- `src/composables`：Vue 生命周期与共享地形种子状态。
- `src/components/home`：地图画布和编辑器界面。
- `src/stores`：绘画工具与选中对象的编辑器状态。
- `src/types`：编辑器领域类型。

## 项目设置

```sh
npm install
```

### 启动开发服务器

```sh
npm run dev
```

### 类型检查并构建

```sh
npm run build
```

### 研发验收

开发任务与当前状态记录在 [`docs/动态开发计划.md`](docs/动态开发计划.md)。每个小任务完成后先执行针对性测试，再执行统一检查：

```sh
npm run check
```

该命令依次运行 Vitest、TypeScript 类型检查和生产构建。验收通过并同步更新动态计划后，为该任务创建一个独立 Git 提交。
