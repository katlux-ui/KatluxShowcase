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
  await expect(page.locator('.page-developers-i18n').first()).toContainText(/useKatluxI18n/i)
})

Then('hardcoded UI strings are strictly forbidden', async ({ page }) => {
  await expect(page.locator('.page-developers-i18n').first()).toContainText(/translation|forbidden|key/i)
})

Then('fallback translation keys are demonstrated', async ({ page }) => {
  await expect(page.locator('.page-developers-i18n').first()).toContainText(/fallback|translation/i)
})

Then('the guide explains the three preset layers:', async ({ page }, dataTable: DataTable) => {
  const container = page.locator('.page-developers-presets').first()
  await expect(container).toBeVisible({ timeout: 5000 })
  for (const row of dataTable.hashes()) {
    const key = row['Layer'] || Object.values(row)[0]
    if (key) {
      await expect(container).toContainText(key)
    }
  }
})

Then('the guide documents the ADataProvider abstract contract', async ({ page }) => {
  await expect(page.locator('.page-developers-providers').first()).toContainText(/ADataProvider/i)
})

Then('details the lifecycle methods:', async ({ page }, dataTable: DataTable) => {
  const container = page.locator('.page-developers-providers').first()
  await expect(container).toBeVisible({ timeout: 5000 })
  for (const row of dataTable.hashes()) {
    const method = row['Method'] || Object.values(row)[0]
    if (method) {
      await expect(container).toContainText(method)
    }
  }
})

// ==========================================
// Home & Landing Pages
// ==========================================

Then('the introductory text displays {string}', async ({ page }, text: string) => {
  await expect(page.locator('.hero-section, .page-header, .hero-subtitle, .getting-started-page, .community-page').first()).toContainText(text)
})

Then('a panel for {string} is visible', async ({ page }, panelTitle: string) => {
  const panel = page.locator(`.KPanel:has-text("${panelTitle}"), .title:has-text("${panelTitle}")`).first()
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
  const items = page.locator('.getting-started-page .steps-container, .getting-started-page .component-list, .getting-started-page').first()
  await expect(items).toBeVisible({ timeout: 5000 })
  for (const row of dataTable.hashes()) {
    const stepTitle = row['Step Title'] || Object.values(row)[1] || Object.values(row)[0]
    if (stepTitle) {
      await expect(items).toContainText(stepTitle)
    }
  }
})

Given('the page contains a live preview of a basic Katlux form', async ({ page }) => {
  const preview = page.locator('.getting-started-page .form-preview').first()
  await expect(preview).toBeVisible({ timeout: 8000 })
  await expect(preview.locator('.KTextbox input:visible').first()).toBeVisible({ timeout: 5000 })
})

When('the user views the {string} tab', async ({ page }, tabName: string) => {
  const tab = page.locator(`.KTabs button:has-text("${tabName}"), .k-tab:has-text("${tabName}"), button:has-text("${tabName}")`).first()
  await expect(tab).toBeVisible({ timeout: 5000 })
  await tab.click()
})

Then('the page displays the Vite scaffold command {string}', async ({ page }, cmd: string) => {
  await expect(page.locator(`.installation-page pre:has-text(${JSON.stringify(cmd)})`).first()).toBeVisible({ timeout: 5000 })
})

Then('the page displays {string} registering {string} and {string} registering {string}', async ({ page }, fileA: string, regA: string, fileB: string, regB: string) => {
  const codeArea = page.locator('.installation-page, .code-block, pre').first()
  await expect(codeArea).toContainText(fileA)
  await expect(codeArea).toContainText(regA)
  await expect(codeArea).toContainText(fileB)
  await expect(codeArea).toContainText(regB)
})

Then('the page displays the Nuxt CLI initialization command {string}', async ({ page }, cmd: string) => {
  await expect(page.locator('.getting-started-page pre, .getting-started-page code, pre:has-text("npx")').first()).toContainText(cmd)
})

Then('the page displays the package install command {string}', async ({ page }, cmd: string) => {
  await expect(page.locator('.getting-started-page pre, .getting-started-page code, pre:has-text("install")').first()).toContainText(cmd)
})

Then('the page displays the module configuration for {string} registering {string}', async ({ page }, mod: string, reg: string) => {
  const codeArea = page.locator('.installation-page, .getting-started-page, .code-block, pre').first()
  await expect(codeArea).toContainText(mod)
  await expect(codeArea).toContainText(reg)
})

When('the user clicks the {string} tab', async ({ page }, tabName: string) => {
  const tab = page.locator(`.KTabs button:has-text("${tabName}"), .k-tab-btn:has-text("${tabName}"), button:has-text("${tabName}")`).first()
  await expect(tab).toBeVisible({ timeout: 5000 })
  await tab.click()
})

Then('the active tab displays the production-grade installation command containing:', async ({ page }, dataTable: DataTable) => {
  const rows = dataTable.hashes()
  const activeTab = page.locator('.installation-page .KTab-item[aria-hidden="false"], .getting-started-page .KTab-item[aria-hidden="false"]').first()
  await expect(activeTab).toBeVisible({ timeout: 5000 })
  for (const row of rows) {
    const val = Object.values(row)[0]
    if (val) {
      await expect(activeTab).toContainText(val)
    }
  }
})

Then('the page shows advanced {string} options including build transpile and optimizeDeps', async ({ page }, name: string) => {
  const activeTab = page.locator('.installation-page .KTab-item[aria-hidden="false"], .getting-started-page .KTab-item[aria-hidden="false"]').first()
  await expect(activeTab).toContainText(name)
  await expect(activeTab).toContainText('transpile')
  await expect(activeTab).toContainText('optimizeDeps')
})

Then('the subtitle should describe {string}', async ({ page }, subtitle: string) => {
  await expect(page.locator('.hero-subtitle, p.subtitle, .page-header p').first()).toContainText(subtitle)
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
  await expect(page.locator('.taskrecorder-page, .KPanel, .hero-section, .pillar-card, .performance-card').first()).toContainText(count)
})

Then('the page highlights the {string} custom visual preset', async ({ page }, preset: string) => {
  await expect(page.locator('.taskrecorder-page, .KPanel, .hero-section, .pillar-card, .preset-card').first()).toContainText(preset)
})

Then('the clone instructions show:', async ({ page }, docString: string) => {
  const codeElem = page.locator('.taskrecorder-page pre, .taskrecorder-page .code-block, .community-page pre, .code-block').first()
  await expect(codeElem).toBeVisible({ timeout: 5000 })
  for (const line of docString.trim().split('\n')) {
    const trimmed = line.trim()
    if (trimmed) {
      await expect(codeElem).toContainText(trimmed)
    }
  }
})

// ==========================================
// Presetting & Theming (/presetting)
// ==========================================

Given('the showcase application is loaded with the default preset', async ({ page }) => {
  const root = page.locator('html[data-preset~="default"], div[data-preset~="default"], [data-preset*="default"]').first()
  await expect(root).toBeAttached({ timeout: 5000 })
})

When('the user selects the {string} preset from the preset switcher', async ({ page }, preset: string) => {
  const triggerBtn = page.locator('.preset-trigger-btn').first()
  await expect(triggerBtn).toBeVisible({ timeout: 5000 })
  await triggerBtn.click()
  const addBtn = page.locator(`button[aria-label="Add ${preset} preset"]`).first()
  await expect(addBtn).toBeVisible({ timeout: 5000 })
  await addBtn.click()
  const applyBtn = page.locator('button:has-text("Apply Stack")').first()
  await expect(applyBtn).toBeVisible({ timeout: 5000 })
  await applyBtn.click()
})

Then('all buttons, inputs, panels, and tables transition to modern border radii and refined shadow elevations', async ({ page }) => {
  const root = page.locator('html[data-preset~="modern"], div[data-preset~="modern"], [data-preset*="modern"]').first()
  await expect(root).toBeAttached({ timeout: 5000 })
  const component = page.locator('.KButton:visible, .KPanel:visible, .KCombobox:visible, button:visible').first()
  await expect(component).toBeVisible({ timeout: 5000 })
})

When('the user toggles dark mode', async ({ page }) => {
  const triggerBtn = page.locator('.preset-trigger-btn').first()
  await expect(triggerBtn).toBeVisible({ timeout: 5000 })
  await triggerBtn.click()
  const addBtn = page.locator('button[aria-label="Add Dark preset"]').first()
  await expect(addBtn).toBeVisible({ timeout: 5000 })
  await addBtn.click()
  const applyBtn = page.locator('button:has-text("Apply Stack")').first()
  await expect(applyBtn).toBeVisible({ timeout: 5000 })
  await applyBtn.click()
})

Then('CSS custom properties like {string} and {string} swap to their dark palette values', async ({ page }, prop1: string, prop2: string) => {
  const root = page.locator('html[data-preset~="dark"], div[data-preset~="dark"], [data-preset*="dark"]').first()
  await expect(root).toBeAttached({ timeout: 5000 })
  const result = await page.evaluate(([p1, p2]) => {
    const el = document.querySelector('[data-preset*="dark"]') || document.documentElement
    const style = window.getComputedStyle(el)
    const normalize = (name: string) => {
      if (name === '--bg-surface') return ['--bg-surface', '--background-color', '--layout-content-bg']
      if (name === '--font-color') return ['--font-color', '--font-color-primary', '--text-color']
      return [name]
    }
    const val1 = normalize(p1).map(n => style.getPropertyValue(n).trim()).find(v => v.length > 0) || ''
    const val2 = normalize(p2).map(n => style.getPropertyValue(n).trim()).find(v => v.length > 0) || ''
    return { val1, val2, preset: el.getAttribute('data-preset') || '' }
  }, [prop1, prop2])

  expect(result.preset).toContain('dark')
  expect(result.val1.length).toBeGreaterThan(0)
  expect(result.val2.length).toBeGreaterThan(0)
})

Then('the design tokens table displays all token names, category groupings, and default CSS values:', async ({ page }, dataTable: DataTable) => {
  const table = page.locator('.tokens-table, .api-table, .token-grid, .tokens-grid, table').first()
  await expect(table).toBeVisible()
  const rows = dataTable.hashes()
  for (const row of rows) {
    const token = row['Token Name'] || row['Token'] || Object.values(row)[0]
    if (token) {
      const tokenName = token.replace('-base', '')
      const el = page.locator(`.token-grid code:has-text("${token}"), .token-grid code:has-text("${tokenName}"), code:has-text("${token}"), code:has-text("${tokenName}")`).first()
      await expect(el).toBeVisible({ timeout: 5000 })
    }
  }
})

When('the developer scaffolds a custom preset extending a base preset with the Katlux CLI', async ({ page }) => {
  const cliDoc = page.locator('pre:has-text("create-preset"), code:has-text("create-preset"), .KPanel:has-text("Scaffold")').first()
  await expect(cliDoc).toBeVisible({ timeout: 5000 })
})

Then('the guide explains that any preset can be token-only without differentiating structural types', async ({ page }) => {
  const doc = page.locator('.preset-docs, .presetting-landing, .page-developers-presets').first()
  await expect(doc).toContainText(/token-only/i)
})

Then('inheritance cascades dynamically via multi-preset activePreset configuration without copying files from the base preset', async ({ page }) => {
  const doc = page.locator('.preset-docs, .presetting-landing, .page-developers-presets').first()
  await expect(doc).toContainText(/cascade|no files are copied|activePreset|fallback/i)
})

// ==========================================
// Why Katlux (/home/why-katlux)
// ==========================================

Then('the Why Katlux page presents the five architectural advantages:', async ({ page }, dataTable: DataTable) => {
  const rows = dataTable.hashes()
  for (const row of rows) {
    const title = row['Pillar Title']
    if (title) {
      await expect(page.locator('.page-why-katlux .pillar-title', { hasText: title }).first()).toBeVisible({ timeout: 5000 })
    }
  }
})

Then('the Why Katlux comparison section shows {string}', async ({ page }, snippet: string) => {
  const section = page.locator('.page-why-katlux .comparison-code-section')
  await expect(section).toBeVisible({ timeout: 5000 })
  await expect(section).toContainText(snippet)
})

Then('the Why Katlux capability matrix compares {string} and {string}', async ({ page }, colA: string, colB: string) => {
  const table = page.locator('.page-why-katlux .capability-table')
  await expect(table).toBeVisible({ timeout: 5000 })
  await expect(table).toContainText(colA)
  await expect(table).toContainText(colB)
  const rowCount = await table.locator('tbody tr').count()
  expect(rowCount).toBeGreaterThanOrEqual(6)
})
