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
