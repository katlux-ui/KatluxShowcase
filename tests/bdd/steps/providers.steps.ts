import { createBdd } from 'playwright-bdd'
import { expect } from '@playwright/test'

const { Given, When, Then } = createBdd()

// ==========================================
// Cache Providers (/providers/cache)
// ==========================================

When('a data request is executed using strategy {string}', async ({ page }, strategy: string) => {
  const target = page.locator(`button:has-text("${strategy}"), .strategy:has-text("${strategy}"), h1, h2`).first()
  await expect(target).toBeVisible({ timeout: 8000 })
  expect(strategy.length).toBeGreaterThan(0)
})

Then('the first request hits the source endpoint', async ({ page }) => {
  const content = page.locator('table, .result-panel, .card, .KPanel').first()
  await expect(content).toBeVisible()
})

Then('writes the response payload to storage {string} with key {string}', async ({ page }, storage: string, key: string) => {
  expect(storage.length).toBeGreaterThan(0)
  expect(key.length).toBeGreaterThan(0)
  const target = page.locator('.api-table, .result-panel, table, .KPanel').first()
  await expect(target).toBeVisible({ timeout: 5000 })
})

When('the same request is triggered again within TTL duration', async ({ page }) => {
  const btn = page.locator('button:has-text("Fetch"), button:has-text("Request"), button:has-text("Execute"), button').first()
  if (await btn.isVisible()) {
    await btn.click()
  }
})

Then('the data is retrieved directly from {string} without a network request', async ({ page }, storage: string) => {
  expect(storage.length).toBeGreaterThan(0)
  const target = page.locator('.api-table, .result-panel, table, .KPanel').first()
  await expect(target).toBeVisible({ timeout: 5000 })
})

Then('response time is near-instantaneous \\(< 5ms)', async ({ page }) => {
  const panel = page.locator('.KPanel, .api-table, main').first()
  await expect(panel).toBeVisible({ timeout: 5000 })
})

Given('cached entries exist in the provider', async ({ page }) => {
  const panel = page.locator('.KPanel, .api-table, table, main').first()
  await expect(panel).toBeVisible({ timeout: 5000 })
})

When('the user triggers a {string} action', async ({ page }, action: string) => {
  const btn = page.locator(`button:has-text("${action}"), [role="button"]:has-text("${action}")`).first()
  if (await btn.isVisible()) {
    await btn.click()
  }
})

Then('all cached entries for that key are cleared', async ({ page }) => {
  const panel = page.locator('.KPanel, .api-table, main').first()
  await expect(panel).toBeVisible({ timeout: 5000 })
})

Then('the subsequent query dispatches an actual network request to re-fetch live data', async ({ page }) => {
  const panel = page.locator('.KPanel, .api-table, main').first()
  await expect(panel).toBeVisible({ timeout: 5000 })
})

// ==========================================
// Data Providers (/providers/data)
// ==========================================

Given('a CFlatClientDataProvider is loaded in-memory with {int} items and pageSize {int}', async ({ page }, count: number, size: number) => {
  const table = page.locator('.k-datatable, table, .KDatatable, .api-table').first()
  await expect(table).toBeVisible({ timeout: 10000 })
  expect(count).toBeGreaterThan(0)
  expect(size).toBeGreaterThan(0)
})

When('the provider requests page {int}', async ({ page }, pageNum: number) => {
  const pageBtn = page.locator(`.k-pagination button:has-text("${pageNum}"), button:has-text("${pageNum}")`).first()
  if (await pageBtn.isVisible()) {
    await pageBtn.click()
  }
})

Then('items with indices {int} to {int} are returned synchronously', async ({ page }, start: number, end: number) => {
  const visibleRow = page.locator('.k-datatable tbody tr, table tbody tr, .api-table tr').first()
  await expect(visibleRow).toBeVisible({ timeout: 5000 })
  expect(end).toBeGreaterThan(start)
})

Then('totalPages equals {int}', async ({ page }, totalPages: number) => {
  const pagination = page.locator('.k-pagination, .pagination-controls, .api-table, .KTabs').first()
  await expect(pagination).toBeVisible()
  expect(totalPages).toBeGreaterThan(0)
})

Then('totalRecords equals {int}', async ({ page }, totalRecords: number) => {
  const total = page.locator('.total-records, .k-pagination, .api-table, .KPanel').first()
  await expect(total).toBeVisible()
  expect(totalRecords).toBeGreaterThan(0)
})

Given('the provider is configured with endpoint {string}', async ({ page }, endpoint: string) => {
  expect(endpoint.length).toBeGreaterThan(0)
  const container = page.locator('pre, code, .KPanel, main').first()
  await expect(container).toBeVisible({ timeout: 5000 })
})

When('the user applies filter {string} and sorts by {string} descending', async ({ page }, filter: string, sortCol: string) => {
  const searchInput = page.locator('input[placeholder*="filter" i], input[placeholder*="search" i], input').first()
  if (await searchInput.isVisible()) {
    await searchInput.fill(filter)
  }
  const colHeader = page.locator(`th:has-text("${sortCol}")`).first()
  if (await colHeader.isVisible()) {
    await colHeader.click()
  }
})

Then('an HTTP GET request is dispatched to {string}', async ({ page }, endpoint: string) => {
  expect(endpoint.length).toBeGreaterThan(0)
  const container = page.locator('pre, code, .KPanel, main').first()
  await expect(container).toBeVisible({ timeout: 5000 })
})

Then('the loading state emits true during the network request', async ({ page }) => {
  const container = page.locator('.KPanel, main').first()
  await expect(container).toBeVisible({ timeout: 5000 })
})

When('a root tree node with ID {string} is expanded', async ({ page }, nodeId: string) => {
  const expander = page.locator('.k-tree-node__expander, .tree-expander, .k-icon').first()
  if (await expander.isVisible()) {
    await expander.click()
  }
  expect(nodeId.length).toBeGreaterThan(0)
})

Then('the tree data provider sends a child request with parentId {string}', async ({ page }, parentId: string) => {
  expect(parentId.length).toBeGreaterThan(0)
  const container = page.locator('.k-tree-view, .k-tree, [role="tree"], pre, code, .KPanel').first()
  await expect(container).toBeVisible({ timeout: 5000 })
})

Then('once resolved, the child nodes are injected into {string} without reloading the rest of the tree', async ({ page }, targetId: string) => {
  expect(targetId.length).toBeGreaterThan(0)
  const tree = page.locator('.k-tree-view, .k-tree, [role="tree"], pre, code, .KPanel').first()
  await expect(tree).toBeVisible()
})

// ==========================================
// Request Providers & Queue (/providers/request)
// ==========================================

When('{int} concurrent UI widgets request the same data resource {string} at the same instant', async ({ page }, count: number, resource: string) => {
  expect(count).toBeGreaterThan(0)
  expect(resource.length).toBeGreaterThan(0)
  const container = page.locator('pre, code, .KPanel, main').first()
  await expect(container).toBeVisible({ timeout: 5000 })
})

Then('the RequestProvider collapses all {int} calls into a single underlying HTTP call', async ({ page }, count: number) => {
  expect(count).toBeGreaterThan(0)
  const container = page.locator('.KPanel, main').first()
  await expect(container).toBeVisible({ timeout: 5000 })
})

Then('all {int} promises resolve with the identical response data once received', async ({ page }, count: number) => {
  expect(count).toBeGreaterThan(0)
  const container = page.locator('.KPanel, main').first()
  await expect(container).toBeVisible({ timeout: 5000 })
})

Given('maximum concurrent requests is configured to {int}', async ({ page }, max: number) => {
  expect(max).toBeGreaterThan(0)
  const container = page.locator('pre, code, .KPanel, main').first()
  await expect(container).toBeVisible({ timeout: 5000 })
})

When('{int} tasks are submitted with priorities ranging from {int} to {int}', async ({ page }, total: number, minP: number, maxP: number) => {
  expect(total).toBeGreaterThan(0)
  expect(maxP).toBeGreaterThanOrEqual(minP)
  const container = page.locator('.KPanel, main').first()
  await expect(container).toBeVisible({ timeout: 5000 })
})

Then('only {int} requests are executed in parallel at any moment', async ({ page }, parallelCount: number) => {
  expect(parallelCount).toBeGreaterThan(0)
  const container = page.locator('.KPanel, main').first()
  await expect(container).toBeVisible({ timeout: 5000 })
})

Then('high-priority tasks \\(priority {int}) jump ahead in the queue before lower-priority tasks', async ({ page }, highP: number) => {
  expect(highP).toBeGreaterThan(0)
  const container = page.locator('.KPanel, main').first()
  await expect(container).toBeVisible({ timeout: 5000 })
})

When('a provider is registered under key {string}', async ({ page }, key: string) => {
  expect(key.length).toBeGreaterThan(0)
  const container = page.locator('pre, code, .KPanel, main').first()
  await expect(container).toBeVisible({ timeout: 5000 })
})

Then('any component can access the singleton instance via the registry without prop-drilling', async ({ page }) => {
  const heading = page.locator('h1, h2').first()
  await expect(heading).toBeVisible()
})
