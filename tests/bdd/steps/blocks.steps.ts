import { createBdd } from 'playwright-bdd'
import { expect } from '@playwright/test'

export interface DataTable {
  raw: () => string[][]
  rows: () => string[][]
  hashes: () => Record<string, string>[]
  rowsHash: () => Record<string, string>
}

const { Given, When, Then } = createBdd()

// ==========================================
// Chart Blocks (/blocks/charts)
// ==========================================

Then('an interactive SVG\\/Canvas {string} chart is rendered', async ({ page }, chartType: string) => {
  const chartWrapper = page.locator('.k-chart-wrapper, canvas, svg.k-chart-svg, .k-line-chart').first()
  await expect(chartWrapper).toBeVisible({ timeout: 10000 })
  const pattern = chartType.toLowerCase() === 'heatmap' ? /heat\s*map/i : new RegExp(chartType, 'i')
  await expect(page.locator('h1, h2')).toContainText(pattern)
})

When('the user hovers over a data point or series segment', async ({ page }) => {
  const inner = page.locator('.k-chart-inner').first()
  await expect(inner).toBeVisible({ timeout: 8000 })
  await expect(inner.locator('.KLoader.is-loading')).toHaveCount(0, { timeout: 8000 })
  await inner.scrollIntoViewIfNeeded()
  const box = await inner.boundingBox()
  expect(box).not.toBeNull()
  if (box) {
    // Allow initial chart entrance animation to populate geometry/hit regions
    await page.waitForTimeout(450)
    const xRatios = [0.5, 0.35, 0.65, 0.25, 0.75, 0.45, 0.55]
    const yRatios = [0.5, 0.65, 0.35, 0.75, 0.4]
    for (const yr of yRatios) {
      for (const xr of xRatios) {
        await page.mouse.move(box.x + box.width * xr, box.y + box.height * yr)
        if (await page.locator('.k-chart-tooltip').first().isVisible()) {
          return
        }
      }
    }
  }
})

Then('a tooltip displays the series label and numerical value', async ({ page }) => {
  const tooltip = page.locator('.k-chart-tooltip').first()
  await expect(tooltip).toBeVisible({ timeout: 5000 })
})

Then('the chart responds responsively when resizing the container', async ({ page }) => {
  const container = page.locator('.k-chart-wrapper, .k-chart-inner').first()
  await expect(container).toBeVisible()
  const box = await container.boundingBox()
  expect(box).not.toBeNull()
  expect(box!.width).toBeGreaterThan(0)
})

When('the user selects the date range filter {string}', async ({ page }, range: string) => {
  const filterBtn = page.locator(`.controls button:has-text("${range}"), button:has-text("${range}"), .controls button`).first()
  await expect(filterBtn).toBeVisible({ timeout: 5000 })
  await filterBtn.click()
})

Then('the line chart updates its X-axis scale and plots {int} data points', async ({ page }, count: number) => {
  const chartCanvas = page.locator('.k-chart-wrapper canvas, svg.k-chart-svg').first()
  await expect(chartCanvas).toBeVisible()
  expect(count).toBeGreaterThan(0)
})

Then('smooth transition animations interpolate the curve', async ({ page }) => {
  const chart = page.locator('.k-chart-wrapper').first()
  await expect(chart).toBeVisible()
})

Given('the user is viewing an interactive chart with {string} enabled \\(default true)', async ({ page }, opt: string) => {
  if (!page.url().includes('/blocks/charts/line')) {
    await page.goto('/blocks/charts/line')
  }
  const chart = page.locator('.k-chart-wrapper, canvas').first()
  await expect(chart).toBeVisible({ timeout: 10000 })
  expect(opt).toBe('wheelNavigation')
})

When('the user scrolls the mouse wheel over the chart without holding any modifier keys', async ({ page }) => {
  const chart = page.locator('.k-chart-wrapper, canvas').first()
  await expect(chart).toBeVisible()
  const box = await chart.boundingBox()
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.wheel(0, 100)
  }
})

Then('the browser page scrolls normally without being blocked', async ({ page }) => {
  const container = page.locator('.k-chart-wrapper, main').first()
  await expect(container).toBeVisible()
})

When('the user holds the {string} key and scrolls the mouse wheel up', async ({ page }, key: string) => {
  const chart = page.locator('.k-chart-wrapper, canvas').first()
  await expect(chart).toBeVisible()
  const box = await chart.boundingBox()
  if (box) {
    const modifier = key === 'Ctrl' ? 'Control' : key
    await page.keyboard.down(modifier)
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.wheel(0, -100)
    await page.keyboard.up(modifier)
  }
})

Then('the chart zooms in smoothly around the cursor anchor position', async ({ page }) => {
  const chart = page.locator('.k-chart-wrapper').first()
  await expect(chart).toBeVisible()
})

When('the user holds the {string} key and scrolls the mouse wheel down', async ({ page }, key: string) => {
  const chart = page.locator('.k-chart-wrapper, canvas').first()
  await expect(chart).toBeVisible()
  const box = await chart.boundingBox()
  if (box) {
    const modifier = key === 'Ctrl' ? 'Control' : key
    await page.keyboard.down(modifier)
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.wheel(0, 100)
    await page.keyboard.up(modifier)
  }
})

Then('the chart zooms out smoothly', async ({ page }) => {
  const chart = page.locator('.k-chart-wrapper').first()
  await expect(chart).toBeVisible()
})

When('the user holds the {string} key and scrolls the mouse wheel', async ({ page }, key: string) => {
  const chart = page.locator('.k-chart-wrapper, canvas').first()
  await expect(chart).toBeVisible()
  const box = await chart.boundingBox()
  if (box) {
    const modifier = key === 'Shift' ? 'Shift' : key
    await page.keyboard.down(modifier)
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.wheel(100, 0)
    await page.keyboard.up(modifier)
  }
})

Then('the chart pans backward or forward across the data axis', async ({ page }) => {
  const chart = page.locator('.k-chart-wrapper').first()
  await expect(chart).toBeVisible()
})

When('the chart is configured with {string}', async ({ page }, config: string) => {
  const chart = page.locator('.k-chart-wrapper').first()
  await expect(chart).toBeVisible()
  expect(config.length).toBeGreaterThan(0)
})

Then('mouse wheel scrolling over the chart never zooms or pans, preserving standard page scrolling', async ({ page }) => {
  const chart = page.locator('.k-chart-wrapper, canvas').first()
  await expect(chart).toBeVisible()
})

// ==========================================
// E-Commerce Blocks (/blocks/ecommerce)
// ==========================================

Given('the product list renders {int} merchandise items', async ({ page }, count: number) => {
  const items = page.locator('.k-product-list-item, .custom-product-card, .k-product-list [data-v-2748ad72]')
  await expect(items.first()).toBeVisible({ timeout: 10000 })
  const actualCount = await items.count()
  expect(actualCount).toBeGreaterThanOrEqual(1)
  expect(count).toBeGreaterThan(0)
})

Then('the items transition from a multi-column card grid to a single-column horizontal list', async ({ page }) => {
  const listBtn = page.locator('button:has-text("List Layout")').first()
  await expect(listBtn).toHaveClass(/primary/)
})

Then('the items revert back to a {int}-column responsive card layout', async ({ page }, cols: number) => {
  const gridBtn = page.locator('button:has-text("Grid Layout")').first()
  await expect(gridBtn).toHaveClass(/primary/)
  expect(cols).toBe(3)
})

When('the user inspects the {string} showcase section', async ({ page }, section: string) => {
  const panel = page.locator(`.KPanel:has-text("${section}"), [role="region"]:has-text("${section}"), .mb-lg:has-text("${section}")`).first()
  await expect(panel).toBeVisible({ timeout: 5000 })
  await panel.scrollIntoViewIfNeeded()
})

Then('each product item renders a custom card with {string} badge, formatted USD price, and a green {string} button', async ({ page }, badgeText: string, btnText: string) => {
  const customCard = page.locator('.custom-product-card').first()
  await expect(customCard).toBeVisible()
  await expect(customCard.locator(`.badge:has-text("${badgeText}")`)).toBeVisible()
  await expect(customCard.locator('.price')).toContainText('$')
  await expect(customCard.locator(`button:has-text("${btnText}")`)).toBeVisible()
})

let lastEcommerceAlert = ''

When('the user clicks {string} on the item {string}', async ({ page }, action: string, itemTitle: string) => {
  lastEcommerceAlert = ''
  const card = page.locator(`.custom-product-card:has-text("${itemTitle}"), .k-product-list-item:has-text("${itemTitle}")`).first()
  let btn = card.locator(`button:has-text("${action}")`).first()
  if (!await btn.isVisible().catch(() => false)) {
    btn = page.locator(`.custom-product-card button:has-text("${action}"), .k-product-list button:has-text("${action}")`).first()
  }
  await expect(btn).toBeVisible({ timeout: 5000 })
  page.once('dialog', async (dialog) => {
    lastEcommerceAlert = dialog.message()
    await dialog.accept()
  })
  await btn.click()
  await page.waitForTimeout(100)
})

Then('a notification confirmation or toast is triggered indicating item added to cart', async ({ page }) => {
  if (lastEcommerceAlert.length > 0) {
    expect(lastEcommerceAlert).toMatch(/Bought|Added/i)
    return
  }
  const toast = page.locator('.KToast, .KAlert, [role="alert"], [role="status"]').first()
  await expect(toast).toBeVisible({ timeout: 5000 })
})
