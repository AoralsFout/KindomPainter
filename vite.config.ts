import { fileURLToPath, URL } from 'node:url'

import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

const MAX_INITIAL_CHUNK_BYTES = 500 * 1024
const MAX_THREE_VENDOR_BYTES = 540 * 1024

function bundleSizeGate(): Plugin {
  return {
    name: 'kingdom-painter-bundle-size-gate',
    generateBundle(_options, bundle) {
      const oversized: string[] = []
      for (const item of Object.values(bundle)) {
        if (item.type !== 'chunk') continue
        const limit = item.fileName.includes('/three-') ? MAX_THREE_VENDOR_BYTES : MAX_INITIAL_CHUNK_BYTES
        if (item.code.length > limit) oversized.push(`${item.fileName} (${Math.ceil(item.code.length / 1024)} kB)`)
      }
      if (oversized.length) this.error(`JavaScript 分块超过 500 kB：${oversized.join('、')}`)
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [
    vue(),
    command === 'serve' ? vueDevTools() : null,
    bundleSizeGate(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    // Three.js 单独缓存；当前已摇树后的 521 kB 原始块（约 130 kB gzip）采用有依据的 540 kB 例外。
    chunkSizeWarningLimit: 540,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/]three[\\/]/, priority: 20 },
            { name: 'vue-platform', test: /node_modules[\\/](?:@vue|vue|pinia|vue-router)[\\/]/, priority: 10 },
          ],
        },
      },
    },
  },
}))
