import { resolve } from 'path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()]
  },
  preload: {
    plugins: [externalizeDepsPlugin()]
  },
  renderer: {
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src')
      }
    },
    plugins: [vue({})],
    worker: {
      format: 'es'
    },
    build: {
      rollupOptions: {
        output: {
          assetFileNames: (assetInfo) => {
            // 确保 worker 文件被正确命名和打包
            if (assetInfo.name && assetInfo.name.endsWith('.js') && assetInfo.name.includes('worker')) {
              return 'assets/[name]-[hash][extname]'
            }
            return 'assets/[name]-[hash][extname]'
          }
        }
      }
    }
  }
})
