import { defineConfig, devices } from '@playwright/test'
import { defineBddConfig } from 'playwright-bdd'

const testDir = defineBddConfig({
  features: 'docs/features/**/*.feature',
  steps: 'tests/bdd/steps/**/*.ts',
  outputDir: '.features-gen',
})

const PORT = process.env.PORT || process.env.NITRO_PORT
const BASE_URL = process.env.BASE_URL || (PORT ? `http://localhost:${PORT}` : undefined)

export default defineConfig({
  testDir,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: [['html', { open: 'never' }], ['list']],
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'npm run preview --workspace=@katlux/showcase',
    url: BASE_URL,
    env: {
      ...(PORT ? { PORT, NITRO_PORT: PORT } : {}),
    },
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
  },
})
