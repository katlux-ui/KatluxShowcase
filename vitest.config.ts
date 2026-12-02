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
    testTimeout: 15000,
    environment: 'happy-dom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.ts', 'packages/*/tests/**/*.spec.ts', 'apps/**/*.spec.ts'],
    exclude: ['**/dist/**', '**/node_modules/**', '**/fixtures/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'text-summary', 'json-summary', 'html'],
      include: [
        'packages/katlux-providers/services/**',
        'packages/katlux-toolkit/src/runtime/**'
      ],
      exclude: [
        '**/*.spec.ts',
        '**/*.test.ts',
        '**/tests/**',
        '**/dist/**',
        '**/types/**'
      ],
      thresholds: {
        statements: 80,
        branches: 80,
        functions: 80,
        lines: 80
      }
    },
    alias: {
      '~': path.resolve(__dirname, './apps/showcase'),
      '@': path.resolve(__dirname, './apps/showcase'),
      '@katlux/providers': path.resolve(__dirname, './packages/katlux-providers/services/index.ts'),
      '#toolkit': path.resolve(__dirname, './packages/katlux-toolkit/src/runtime'),
      '#preset-modern': path.resolve(__dirname, './packages/katlux-preset-modern/src/runtime'),
      '#preset-dark': path.resolve(__dirname, './packages/katlux-preset-dark/src/runtime'),
      '#block-charts': path.resolve(__dirname, './packages/katlux-block-charts/src/runtime'),
      '#block-ecommerce': path.resolve(__dirname, './packages/katlux-block-ecommerce/src/runtime'),
      '#providers': path.resolve(__dirname, './packages/katlux-providers/services'),
      '#app': path.resolve(__dirname, './tests/mocks/app.ts'),
      '@katlux/toolkit/cli': path.resolve(__dirname, './packages/katlux-toolkit/bin/create-preset.mjs'),
      '@katlux/toolkit/types': path.resolve(__dirname, './packages/katlux-toolkit/types.ts'),
      '@katlux/toolkit/composables': path.resolve(__dirname, './packages/katlux-toolkit/src/runtime/composables'),
      '@katlux/toolkit/utils': path.resolve(__dirname, './packages/katlux-toolkit/src/runtime/utils'),
      '@katlux/toolkit/components': path.resolve(__dirname, './packages/katlux-toolkit/src/runtime/components'),
      '@katlux/toolkit': path.resolve(__dirname, './packages/katlux-toolkit/src/runtime'),
      '@katlux/block-charts': path.resolve(__dirname, './packages/katlux-block-charts/src/runtime'),
      '@katlux/block-ecommerce': path.resolve(__dirname, './packages/katlux-block-ecommerce/src/runtime'),
      '@katlux/preset-modern': path.resolve(__dirname, './packages/katlux-preset-modern/src/runtime'),
      '@katlux/preset-dark': path.resolve(__dirname, './packages/katlux-preset-dark/src/runtime'),
      '@katlux/mcp-core': path.resolve(__dirname, './packages/katlux-mcp-core/src/index.ts'),
      '@katlux/mcp-helper': path.resolve(__dirname, './packages/katlux-mcp-helper/src/index.ts'),
      '@katlux/mcp-workflow': path.resolve(__dirname, './packages/katlux-mcp-workflow/src/index.ts')
    }
  }
})
