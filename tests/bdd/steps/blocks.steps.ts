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
        if (await page.locator('.k-chart-tooltip').count() > 0) {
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
  const filterBtn = page.locator(`.controls button:has-text("${range}")`).first()
  await expect(filterBtn).toBeVisible({ timeout: 5000 })
  await filterBtn.click()
})

Then('the line chart updates its X-axis scale and plots {int} data points', async ({ page }, count: number) => {
  const chartWrapper = page.locator('.k-chart-wrapper').first()
  await expect(chartWrapper).toBeVisible({ timeout: 5000 })
  await expect(chartWrapper).toHaveAttribute('data-point-count', String(count), { timeout: 5000 })
  await expect(chartWrapper.locator('canvas').first()).toBeVisible({ timeout: 5000 })
})

Then('smooth transition animations interpolate the curve', async ({ page }) => {
  const canvas = page.locator('.k-chart-wrapper canvas').first()
  await expect(canvas).toBeVisible({ timeout: 5000 })
  await page.waitForTimeout(450)
  const snapshot = await canvas.evaluate((el: HTMLCanvasElement) => ({
    width: el.width,
    height: el.height,
    dataUrlLength: el.toDataURL().length
  }))
  expect(snapshot.width).toBeGreaterThan(0)
  expect(snapshot.height).toBeGreaterThan(0)
  expect(snapshot.dataUrlLength).toBeGreaterThan(100)
})

let chartScrollYBeforeWheel = 0
let chartCanvasBeforeZoomIn = ''
let chartScaleAfterZoomIn = 1
let chartCanvasBeforeZoomOut = ''
let chartPanXBeforePan = 0
let chartCanvasBeforePan = ''

Given('the user is viewing an interactive chart with {string} enabled \\(default true\\)', async ({ page }, opt: string) => {
  if (!page.url().includes('/blocks/charts/line')) {
    await page.goto('/blocks/charts/line', { waitUntil: 'networkidle' })
  }
  const chart = page.locator('.k-chart-wrapper').first()
  await expect(chart).toBeVisible({ timeout: 10000 })
  await expect(chart.locator('.KLoader.is-loading')).toHaveCount(0, { timeout: 8000 })
  const kebabOpt = opt.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase()
  await expect(chart).toHaveAttribute(`data-${kebabOpt}`, 'true')
  await expect(chart).toHaveAttribute('data-zoom-scale', '1.00')
  await expect(chart.locator('.k-chart-controls')).toBeVisible()
  await page.waitForTimeout(450)
})

When('the user scrolls the mouse wheel over the chart without holding any modifier keys', async ({ page }) => {
  const chart = page.locator('.k-chart-wrapper').first()
  await expect(chart).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 0))
  chartScrollYBeforeWheel = await page.evaluate(() => window.scrollY)
  const box = await chart.boundingBox()
  expect(box).not.toBeNull()
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.wheel(0, 200)
  }
})

Then('the browser page scrolls normally without being blocked', async ({ page }) => {
  await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 3000 }).toBeGreaterThan(chartScrollYBeforeWheel)
  const chart = page.locator('.k-chart-wrapper').first()
  await expect(chart).toHaveAttribute('data-zoom-scale', '1.00')
})

When('the user holds the {string} key and scrolls the mouse wheel up', async ({ page }, key: string) => {
  const chart = page.locator('.k-chart-wrapper').first()
  await expect(chart).toBeVisible()
  await chart.scrollIntoViewIfNeeded()
  chartCanvasBeforeZoomIn = await chart.locator('canvas').first().evaluate((c: HTMLCanvasElement) => c.toDataURL())
  const box = await chart.boundingBox()
  expect(box).not.toBeNull()
  if (box) {
    const modifier = key === 'Ctrl' ? 'Control' : key
    await page.keyboard.down(modifier)
    await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5)
    await page.mouse.wheel(0, -100)
    await page.mouse.wheel(0, -100)
    await page.keyboard.up(modifier)
  }
})

Then('the chart zooms in smoothly around the cursor anchor position', async ({ page }) => {
  const chart = page.locator('.k-chart-wrapper').first()
  await expect(chart).toHaveClass(/k-chart--pannable/, { timeout: 3000 })
  chartScaleAfterZoomIn = parseFloat((await chart.getAttribute('data-zoom-scale')) || '1')
  expect(chartScaleAfterZoomIn).toBeGreaterThan(1)
  const panX = parseFloat((await chart.getAttribute('data-pan-x')) || '0')
  expect(panX).toBeGreaterThan(0)
  await expect.poll(
    () => chart.locator('canvas').first().evaluate((c: HTMLCanvasElement) => c.toDataURL()),
    { timeout: 3000 }
  ).not.toBe(chartCanvasBeforeZoomIn)
})

When('the user holds the {string} key and scrolls the mouse wheel down', async ({ page }, key: string) => {
  const chart = page.locator('.k-chart-wrapper').first()
  await expect(chart).toBeVisible()
  chartCanvasBeforeZoomOut = await chart.locator('canvas').first().evaluate((c: HTMLCanvasElement) => c.toDataURL())
  const box = await chart.boundingBox()
  expect(box).not.toBeNull()
  if (box) {
    const modifier = key === 'Ctrl' ? 'Control' : key
    await page.keyboard.down(modifier)
    await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5)
    await page.mouse.wheel(0, 100)
    await page.keyboard.up(modifier)
  }
})

Then('the chart zooms out smoothly', async ({ page }) => {
  const chart = page.locator('.k-chart-wrapper').first()
  await expect.poll(
    async () => parseFloat((await chart.getAttribute('data-zoom-scale')) || '1'),
    { timeout: 3000 }
  ).toBeLessThan(chartScaleAfterZoomIn)
  const currentScale = parseFloat((await chart.getAttribute('data-zoom-scale')) || '1')
  expect(currentScale).toBeGreaterThan(1)
  await expect.poll(
    () => chart.locator('canvas').first().evaluate((c: HTMLCanvasElement) => c.toDataURL()),
    { timeout: 3000 }
  ).not.toBe(chartCanvasBeforeZoomOut)
})

When('the user holds the {string} key and scrolls the mouse wheel', async ({ page }, key: string) => {
  const chart = page.locator('.k-chart-wrapper').first()
  await expect(chart).toBeVisible()
  chartPanXBeforePan = parseFloat((await chart.getAttribute('data-pan-x')) || '0')
  chartCanvasBeforePan = await chart.locator('canvas').first().evaluate((c: HTMLCanvasElement) => c.toDataURL())
  const box = await chart.boundingBox()
  expect(box).not.toBeNull()
  if (box) {
    const modifier = key === 'Shift' ? 'Shift' : key
    await page.keyboard.down(modifier)
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.wheel(0, 120)
    await page.keyboard.up(modifier)
  }
})

Then('the chart pans backward or forward across the data axis', async ({ page }) => {
  const chart = page.locator('.k-chart-wrapper').first()
  await expect.poll(
    async () => parseFloat((await chart.getAttribute('data-pan-x')) || '0'),
    { timeout: 3000 }
  ).not.toBe(chartPanXBeforePan)
  await expect.poll(
    () => chart.locator('canvas').first().evaluate((c: HTMLCanvasElement) => c.toDataURL()),
    { timeout: 3000 }
  ).not.toBe(chartCanvasBeforePan)
})

When('the chart is configured with {string}', async ({ page }, config: string) => {
  const chart = page.locator('.k-chart-wrapper').first()
  await expect(chart).toBeVisible()
  if (config.includes('wheelNavigation') && config.includes('false')) {
    const toggleBtn = page.locator('.controls button.wheel-nav-toggle').first()
    await expect(toggleBtn).toBeVisible({ timeout: 5000 })
    if ((await chart.getAttribute('data-wheel-navigation')) === 'true') {
      await toggleBtn.click()
    }
    await expect(chart).toHaveAttribute('data-wheel-navigation', 'false')
  }
})

Then('mouse wheel scrolling over the chart never zooms or pans, preserving standard page scrolling', async ({ page }) => {
  const chart = page.locator('.k-chart-wrapper').first()
  await expect(chart).toHaveAttribute('data-wheel-navigation', 'false')
  const scaleBefore = await chart.getAttribute('data-zoom-scale')
  const panBefore = await chart.getAttribute('data-pan-x')
  await chart.scrollIntoViewIfNeeded()
  const box = await chart.boundingBox()
  expect(box).not.toBeNull()
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.keyboard.down('Control')
    await page.mouse.wheel(0, -100)
    await page.keyboard.up('Control')
    await page.keyboard.down('Shift')
    await page.mouse.wheel(0, 100)
    await page.keyboard.up('Shift')
  }
  await expect(chart).toHaveAttribute('data-zoom-scale', scaleBefore || '1.00')
  await expect(chart).toHaveAttribute('data-pan-x', panBefore || '0.00')

  await page.evaluate(() => window.scrollTo(0, 0))
  const scrollYBefore = await page.evaluate(() => window.scrollY)
  await page.mouse.wheel(0, 180)
  await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 3000 }).toBeGreaterThan(scrollYBefore)
})

// ==========================================
// E-Commerce Blocks (/blocks/ecommerce)
// ==========================================

Given('the product list renders {int} merchandise items', async ({ page }, count: number) => {
  const defaultList = page.locator('.k-product-list:not(.is-virtual-scroll):has(.k-product-list-item)').first()
  const items = defaultList.locator('.k-product-list-item')
  await expect(items.first()).toBeVisible({ timeout: 10000 })
  await expect(items).toHaveCount(count)
})

Then('the items transition from a multi-column card grid to a single-column horizontal list', async ({ page }) => {
  const listBtn = page.locator('button:has-text("List Layout")').first()
  await expect(listBtn).toHaveClass(/primary/)
  const defaultList = page.locator('.k-product-list:not(.is-virtual-scroll):has(.k-product-list-item)').first()
  await expect(defaultList).toHaveClass(/is-list/)
  const flexDir = await defaultList.locator('.list-container').first().evaluate((el) => getComputedStyle(el).flexDirection)
  expect(flexDir).toBe('column')
})

Then('the items revert back to a {int}-column responsive card layout', async ({ page }, cols: number) => {
  const gridBtn = page.locator('button:has-text("Grid Layout")').first()
  await expect(gridBtn).toHaveClass(/primary/)
  const defaultList = page.locator('.k-product-list:not(.is-virtual-scroll):has(.k-product-list-item)').first()
  await expect(defaultList).toHaveClass(/is-grid/)
  const colTracks = await defaultList.locator('.list-container').first().evaluate((el) => getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length)
  expect(colTracks).toBe(cols)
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
  const btn = page.locator(`.k-product-list-item:has-text("${itemTitle}") button:has-text("${action}"), .custom-product-card:has-text("${itemTitle}") button:has-text("${action}")`).first()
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
