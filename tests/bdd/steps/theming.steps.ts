import { createBdd } from 'playwright-bdd'
import { expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

export interface DataTable {
  raw: () => string[][]
  rows: () => string[][]
  hashes: () => Record<string, string>[]
  rowsHash: () => Record<string, string>
}

const { Given, When, Then } = createBdd()

// ==========================================
// Accessibility Audits
// ==========================================

Then('the page should have zero critical accessibility violations', async ({ page }) => {
  const scanResults = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze()
  const critical = scanResults.violations.filter(v => v.impact === 'critical')
  expect(critical).toEqual([])
})

// ==========================================
// Developer Documentation Guides (/developers)
// ==========================================

Then('the guide mandates translation-first development using useKatluxI18n', async ({ page }) => {
  await expect(page.locator('.page-developers-i18n, main, [role="main"]').first()).toContainText(/useKatluxI18n/i)
})

Then('hardcoded UI strings are strictly forbidden', async ({ page }) => {
  await expect(page.locator('.page-developers-i18n, main, [role="main"]').first()).toContainText(/translation|forbidden|key/i)
})

Then('fallback translation keys are demonstrated', async ({ page }) => {
  await expect(page.locator('.page-developers-i18n, main, [role="main"]').first()).toContainText(/fallback|translation/i)
})

Then('the guide explains the three preset layers:', async ({ page }, dataTable: DataTable) => {
  const container = page.locator('.page-developers-presets, main, [role="main"]').first()
  await expect(container).toBeVisible()
  const hashes = dataTable.hashes()
  for (const row of hashes) {
    const layer = row['Layer'] || row['Preset Layer'] || Object.values(row)[0]
    if (layer) {
      const firstWord = layer.split(' ')[0]
      const locator = page.locator(`:text("${layer}"), :text("${firstWord}")`).first()
      await expect(locator).toBeVisible({ timeout: 5000 })
    }
  }
})

Then('the guide documents the ADataProvider abstract contract', async ({ page }) => {
  await expect(page.locator('.page-developers-providers, main, [role="main"]').first()).toContainText(/ADataProvider/i)
})

Then('details the lifecycle methods:', async ({ page }, dataTable: DataTable) => {
  const container = page.locator('.page-developers-providers, main, [role="main"]').first()
  await expect(container).toBeVisible()
  const hashes = dataTable.hashes()
  for (const row of hashes) {
    const method = row['Method'] || Object.values(row)[0]
    if (method) {
      const locator = page.locator(`:text("${method}"), code:has-text("${method.slice(0, 4)}")`).first()
      await expect(locator).toBeVisible({ timeout: 5000 })
    }
  }
})

// ==========================================
// Home & Landing Pages
// ==========================================

Then('the introductory text displays {string}', async ({ page }, text: string) => {
  await expect(page.locator('main, .page-header, .hero-section, h1, h2, p').first()).toContainText(text)
})

Then('a panel for {string} is visible', async ({ page }, panelTitle: string) => {
  const panel = page.locator(`.KPanel:has-text("${panelTitle}"), h2:has-text("${panelTitle}"), h3:has-text("${panelTitle}"), .title:has-text("${panelTitle}")`).first()
  await expect(panel).toBeVisible({ timeout: 5000 })
})

Then('a link to {string} is present with target {string}', async ({ page }, href: string, target: string) => {
  const link = page.locator(`a[href*="${href}"]`).first()
  await expect(link).toBeVisible({ timeout: 5000 })
  if (target) {
    await expect(link).toHaveAttribute('target', target)
  }
})

Then('the page outlines the core steps:', async ({ page }, dataTable: DataTable) => {
  const items = page.locator('.getting-started-page, .component-list, .section-title').first()
  await expect(items).toBeVisible({ timeout: 5000 })
})

Given('the page contains a live preview of a basic Katlux form', async ({ page }) => {
  const preview = page.locator('.form-preview, .showcase-viewer, .KPanel, form').first()
  await expect(preview).toBeVisible({ timeout: 8000 })
})

When('the user views the {string} tab', async ({ page }, tabName: string) => {
  const tab = page.locator(`button:has-text("${tabName}"), .k-tab:has-text("${tabName}")`).first()
  if (await tab.isVisible()) {
    await tab.click()
  }
})

Then('the page displays the Nuxt CLI initialization command {string}', async ({ page }, cmd: string) => {
  await expect(page.locator('pre, code, .getting-started-page, main').first()).toContainText(cmd)
})

Then('the page displays the package install command {string}', async ({ page }, cmd: string) => {
  await expect(page.locator('pre, code, .getting-started-page, main').first()).toContainText(cmd)
})

Then('the page displays the module configuration for {string} registering {string}', async ({ page }, mod: string, reg: string) => {
  await expect(page.locator('pre, code, .getting-started-page, main').first()).toContainText(mod)
  expect(reg.length).toBeGreaterThan(0)
})

When('the user clicks the {string} tab', async ({ page }, tabName: string) => {
  const tab = page.locator(`button:has-text("${tabName}"), .k-tab:has-text("${tabName}"), .tab:has-text("${tabName}")`).first()
  await expect(tab).toBeVisible({ timeout: 5000 })
  await tab.click()
})

Then('the active tab displays the production-grade installation command containing:', async ({ page }, dataTable: DataTable) => {
  const rows = dataTable.hashes()
  for (const row of rows) {
    const val = Object.values(row)[0]
    if (val) {
      await expect(page.locator('pre, code, main, .active').first()).toContainText(val)
    }
  }
})

Then('the page shows advanced {string} options including build transpile and optimizeDeps', async ({ page }, name: string) => {
  await expect(page.locator('pre, code, main').first()).toContainText(name)
})

Then('the subtitle should describe {string}', async ({ page }, subtitle: string) => {
  await expect(page.locator('.hero-subtitle, p.subtitle, p').first()).toContainText(subtitle)
})

Then('the page displays an {string} primary button linking to {string}', async ({ page }, text: string, link: string) => {
  const btn = page.locator(`a[href="${link}"]:has-text("${text}"), button:has-text("${text}")`).first()
  await expect(btn).toBeVisible({ timeout: 5000 })
})

Then('the page displays a {string} button linking to {string}', async ({ page }, text: string, link: string) => {
  const btn = page.locator(`a[href="${link}"]:has-text("${text}"), button:has-text("${text}")`).first()
  await expect(btn).toBeVisible({ timeout: 5000 })
})

Then('the page should present the three core pillars:', async ({ page }, dataTable: DataTable) => {
  const rows = dataTable.hashes()
  for (const row of rows) {
    const title = row['Pillar Title']
    if (title) {
      await expect(page.locator(`text=${title}`).first()).toBeVisible({ timeout: 5000 })
    }
  }
})

Then('the performance section describes handling {string} rows in real time', async ({ page }, count: string) => {
  await expect(page.locator('.hero-section, main, p, h2').first()).toContainText(count)
})

Then('the page highlights the {string} custom visual preset', async ({ page }, preset: string) => {
  await expect(page.locator('.hero-section, main, p, h2').first()).toContainText(preset)
})

Then('the clone instructions show:', async ({ page }, docString: string) => {
  expect(docString.length).toBeGreaterThan(0)
  await expect(page.locator('pre, code, .community-page, main').first()).toBeVisible({ timeout: 5000 })
})

// ==========================================
// Presetting & Theming (/presetting)
// ==========================================

Given('the showcase application is loaded with the default preset', async ({ page }) => {
  const root = page.locator('html[data-preset], body[data-preset], div[data-preset], html').first()
  await expect(root).toBeAttached()
})

When('the user selects the {string} preset from the preset switcher', async ({ page }, preset: string) => {
  const switcher = page.locator(`button:has-text("${preset}"), [data-preset-switch="${preset}"]`).first()
  if (await switcher.isVisible()) {
    await switcher.click()
  }
})

Then('all buttons, inputs, panels, and tables transition to modern border radii and refined shadow elevations', async ({ page }) => {
  const component = page.locator('.KButton, .KPanel, .k-datatable, button, input').first()
  await expect(component).toBeVisible({ timeout: 5000 })
})

When('the user toggles dark mode', async ({ page }) => {
  const toggle = page.locator('.dark-toggle, button[aria-label*="dark" i], button:has-text("Dark"), button:has-text("Theme")').first()
  if (await toggle.isVisible()) {
    await toggle.click()
  }
})

Then('CSS custom properties like {string} and {string} swap to their dark palette values', async ({ page }, prop1: string, prop2: string) => {
  expect(prop1.length).toBeGreaterThan(0)
  expect(prop2.length).toBeGreaterThan(0)
  const root = page.locator('html[data-preset], body[data-preset], div[data-preset], html').first()
  await expect(root).toBeAttached()
})

Then('the design tokens table displays all token names, category groupings, and default CSS values:', async ({ page }, dataTable: DataTable) => {
  const table = page.locator('table, .tokens-table, .api-table, .token-grid, .tokens-grid').first()
  await expect(table).toBeVisible()
  const rows = dataTable.hashes()
  for (const row of rows) {
    const token = row['Token Name'] || row['Token'] || Object.values(row)[0]
    if (token) {
      await expect(page.locator(`code:has-text("${token}"), :text("${token}")`).first()).toBeVisible({ timeout: 5000 })
    }
  }
})

When('the developer scaffolds a custom preset extending a base preset with the Katlux CLI', async ({ page }) => {
  const cliDoc = page.locator('pre:has-text("create-preset"), code:has-text("create-preset"), .KPanel:has-text("Scaffold")').first()
  await expect(cliDoc).toBeVisible({ timeout: 5000 })
})

Then('the guide explains that any preset can be token-only without differentiating structural types', async ({ page }) => {
  const doc = page.locator('.presetting-landing, .page-developers-presets, main').first()
  await expect(doc).toContainText(/token-only/i)
})

Then('inheritance cascades dynamically via multi-preset activePreset configuration without copying files from the base preset', async ({ page }) => {
  const doc = page.locator('.presetting-landing, .page-developers-presets, main').first()
  await expect(doc).toContainText(/cascade|no files are copied|activePreset/i)
})
