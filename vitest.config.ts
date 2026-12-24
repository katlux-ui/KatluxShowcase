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
        'packages/katlux-toolkit/src/runtime/**',
        'packages/katlux-block-charts/src/runtime/**',
        'packages/katlux-block-ecommerce/src/runtime/**',
        'packages/katlux-preset-dark/src/runtime/**',
        'packages/katlux-preset-modern/src/runtime/**',
        'packages/katlux-mcp-core/src/**',
        'packages/katlux-mcp-helper/src/**',
        'packages/katlux-mcp-workflow/src/**'
      ],
      exclude: [
        '**/*.spec.ts',
        '**/*.test.ts',
        '**/*.d.ts',
        '**/*.scss',
        '**/*.css',
        '**/tests/**',
        '**/dist/**',
        '**/types/**'
      ],
      thresholds: {
        statements: 80,
        branches: 75,
        functions: 80,
        lines: 80,
        'packages/katlux-providers/services/**': {
          statements: 88,
          branches: 80,
          functions: 90,
          lines: 90
        },
        'packages/katlux-toolkit/src/runtime/**': {
          statements: 85,
          branches: 75,
          functions: 88,
          lines: 88
        },
        'packages/katlux-block-charts/src/runtime/**': {
          statements: 20,
          branches: 28,
          functions: 18,
          lines: 20
        },
        'packages/katlux-block-ecommerce/src/runtime/**': {
          statements: 85,
          branches: 62,
          functions: 90,
          lines: 85
        },
        'packages/katlux-preset-dark/src/runtime/**': {
          statements: 80,
          branches: 50,
          functions: 80,
          lines: 80
        },
        'packages/katlux-preset-modern/src/runtime/**': {
          statements: 65,
          branches: 60,
          functions: 55,
          lines: 65
        },
        'packages/katlux-mcp-core/src/**': {
          statements: 84,
          branches: 75,
          functions: 85,
          lines: 86
        },
        'packages/katlux-mcp-helper/src/**': {
          statements: 78,
          branches: 65,
          functions: 88,
          lines: 78
        },
        'packages/katlux-mcp-workflow/src/**': {
          statements: 82,
          branches: 70,
          functions: 82,
          lines: 85
        }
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
      '@katlux/block-charts/types': path.resolve(__dirname, './packages/katlux-block-charts/types.ts'),
      '@katlux/block-charts': path.resolve(__dirname, './packages/katlux-block-charts/src/runtime'),
      '@katlux/block-ecommerce/types': path.resolve(__dirname, './packages/katlux-block-ecommerce/types.ts'),
      '@katlux/block-ecommerce': path.resolve(__dirname, './packages/katlux-block-ecommerce/src/runtime'),
      '@katlux/preset-modern/types': path.resolve(__dirname, './packages/katlux-preset-modern/types.ts'),
      '@katlux/preset-modern': path.resolve(__dirname, './packages/katlux-preset-modern/src/runtime'),
      '@katlux/preset-dark/types': path.resolve(__dirname, './packages/katlux-preset-dark/types.ts'),
      '@katlux/preset-dark': path.resolve(__dirname, './packages/katlux-preset-dark/src/runtime'),
      '@katlux/mcp-core/types': path.resolve(__dirname, './packages/katlux-mcp-core/types.ts'),
      '@katlux/mcp-core': path.resolve(__dirname, './packages/katlux-mcp-core/src/index.ts'),
      '@katlux/mcp-helper/types': path.resolve(__dirname, './packages/katlux-mcp-helper/types.ts'),
      '@katlux/mcp-helper': path.resolve(__dirname, './packages/katlux-mcp-helper/src/index.ts'),
      '@katlux/mcp-workflow/types': path.resolve(__dirname, './packages/katlux-mcp-workflow/types.ts'),
      '@katlux/mcp-workflow': path.resolve(__dirname, './packages/katlux-mcp-workflow/src/index.ts')
    }
  }
})
