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
    include: ['tests/**/*.test.ts', 'packages/**/*.spec.ts', '!**/dist/**'],
    exclude: ['**/dist/**', '**/node_modules/**'],
    alias: {
      '~': path.resolve(__dirname, './apps/showcase'),
      '@': path.resolve(__dirname, './apps/showcase'),
      '@katlux/providers/nuxtAppCompat': path.resolve(__dirname, './packages/katlux-providers/services/nuxtAppCompat.server.ts'),
      '@katlux/providers': path.resolve(__dirname, './packages/katlux-providers/services/index.ts'),
      '#toolkit': path.resolve(__dirname, './packages/katlux-toolkit/src/runtime'),
      '#providers': path.resolve(__dirname, './packages/katlux-providers/services/index.ts'),
      '#app': path.resolve(__dirname, './tests/mocks/app.ts')
    }
  }
})
