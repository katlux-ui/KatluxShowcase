import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import path from 'path'

export default defineConfig({
  plugins: [
    vue({
      template: {
        compilerOptions: {
          isCustomElement: (tag) => tag.startsWith('nuxt-')
        }
      }
    })
  ],
  test: {
    environment: 'happy-dom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.ts', 'packages/**/*.spec.ts'],
    alias: {
      '~': path.resolve(__dirname, './apps/showcase'),
      '@': path.resolve(__dirname, './apps/showcase'),
      '@katlux/providers/nuxtAppCompat': path.resolve(__dirname, './packages/katlux-providers/dist/nuxtAppCompat.mjs'),
      '@katlux/providers': path.resolve(__dirname, './packages/katlux-providers/dist/index.mjs'),
      '#toolkit': path.resolve(__dirname, './packages/katlux-toolkit/src/runtime'),
      '#providers': path.resolve(__dirname, './packages/katlux-providers/dist/index.mjs'),
      '#app': path.resolve(__dirname, './tests/mocks/app.ts')
    }
  }
})
