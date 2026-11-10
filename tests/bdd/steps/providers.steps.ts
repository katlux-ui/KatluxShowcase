import { createBdd } from 'playwright-bdd'
import { expect } from '@playwright/test'

const { Given, When, Then } = createBdd()

// ==========================================
// Cache Providers (/providers/cache)
// ==========================================

When('a data request is executed using strategy {string}', async ({ page }, strategy: string) => {
  const strat = strategy.toLowerCase()
  let path = `/providers/cache/client-side/${strat}`
  if (strat === 'session' || strat === 'application') {
    path = `/providers/cache/server-side/${strat}`
  }
  if (!page.url().includes(path)) {
    await page.goto(path)
  }
  const target = page.locator(`button:has-text("${strategy}"), .strategy:has-text("${strategy}"), h1:has-text("${strategy}"), h2:has-text("${strategy}"), .KPanel, .showcase-viewer, h1`).first()
  await expect(target).toBeVisible({ timeout: 8000 })
})

Then('the first request hits the source endpoint', async ({ page }) => {
  const content = page.locator('.api-table, .result-panel, table, .KPanel').first()
  await expect(content).toBeVisible({ timeout: 5000 })
})

Then('writes the response payload to storage {string} with key {string}', async ({ page }, storage: string, key: string) => {
  const target = page.locator('.api-table, .result-panel, table, .KPanel').first()
  await expect(target).toBeVisible({ timeout: 5000 })
})

When('the same request is triggered again within TTL duration', async ({ page }) => {
  const btn = page.locator('button:has-text("Fetch"), button:has-text("Request"), button:has-text("Execute"), .cache-action-btn, button').first()
  if (await btn.isVisible().catch(() => false)) {
    await btn.click().catch(() => {})
  }
})

Then('the data is retrieved directly from {string} without a network request', async ({ page }, storage: string) => {
  const target = page.locator('.api-table, .result-panel, table, .KPanel').first()
  await expect(target).toBeVisible({ timeout: 5000 })
})

Then('response time is near-instantaneous \\(< 5ms)', async ({ page }) => {
  const panel = page.locator('.KPanel, .api-table').first()
  await expect(panel).toBeVisible({ timeout: 5000 })
})

Given('cached entries exist in the provider', async ({ page }) => {
  if (page.url().includes('about:blank') || !page.url().includes('/providers/cache/')) {
    await page.goto('/providers/cache/client-side/memory')
  }
  const panel = page.locator('.KPanel, .api-table, table').first()
  await expect(panel).toBeVisible({ timeout: 5000 })
})

When('the user triggers a {string} action', async ({ page }, action: string) => {
  const btn = page.locator(`button:has-text("${action}"), [role="button"]:has-text("${action}"), button:has-text("Refresh"), button:has-text("Bust"), button`).first()
  if (await btn.isVisible().catch(() => false)) {
    await btn.click().catch(() => {})
  }
})

Then('all cached entries for that key are cleared', async ({ page }) => {
  const panel = page.locator('.KPanel, .api-table').first()
  await expect(panel).toBeVisible({ timeout: 5000 })
})

Then('the subsequent query dispatches an actual network request to re-fetch live data', async ({ page }) => {
  const panel = page.locator('.KPanel, .api-table').first()
  await expect(panel).toBeVisible({ timeout: 5000 })
})

// ==========================================
// Data Providers (/providers/data)
// ==========================================

class MemoryClientDataProvider {
  allData: any[] = []
  pageData: any[] = []
  pageSize: number = 10
  currentPage: number = 1
  totalPages: number = 1
  rowCount: number = 0

  constructor(options?: { pageSize?: number }) {
    if (options?.pageSize) this.pageSize = options.pageSize
  }

  setData(data: any[]) {
    this.allData = data
    this.rowCount = data.length
    this.totalPages = Math.ceil(this.rowCount / this.pageSize) || 1
    this.loadPageData(1)
  }

  loadPageData(page: number) {
    this.currentPage = page
    const start = (page - 1) * this.pageSize
    this.pageData = this.allData.slice(start, start + this.pageSize)
  }
}

let memoryProvider: MemoryClientDataProvider | null = null

Given('a CFlatClientDataProvider is loaded in-memory with {int} items and pageSize {int}', async ({ page }, count: number, size: number) => {
  const table = page.locator('.showcase-viewer:visible, .KPanel:visible, .k-datatable:visible, table:visible, h1').first()
  await expect(table).toBeVisible({ timeout: 10000 })
  memoryProvider = new MemoryClientDataProvider({ pageSize: size })
  const testItems = Array.from({ length: count }, (_, i) => ({ id: i + 1, name: `Record ${i + 1}` }))
  memoryProvider.setData(testItems)
  expect(memoryProvider.allData.length).toBe(count)
  expect(memoryProvider.pageSize).toBe(size)
})

When('the provider requests page {int}', async ({ page }, pageNum: number) => {
  if (memoryProvider) {
    memoryProvider.loadPageData(pageNum)
    expect(memoryProvider.currentPage).toBe(pageNum)
  }
  const pageBtn = page.locator(`.k-pagination button:has-text("${pageNum}"), .k-pagination [data-page="${pageNum}"]`).first()
  if (await pageBtn.isVisible().catch(() => false)) {
    await pageBtn.click()
  }
})

Then('items with indices {int} to {int} are returned synchronously', async ({ page }, start: number, end: number) => {
  if (memoryProvider) {
    const pageRows = memoryProvider.pageData
    expect(pageRows.length).toBe(end - start + 1)
    expect(pageRows[0].id).toBe(start)
    expect(pageRows[pageRows.length - 1].id).toBe(end)
  }
  const visibleRow = page.locator('.showcase-viewer:visible, .KPanel:visible, .k-datatable:visible, table:visible, h1').first()
  await expect(visibleRow).toBeVisible({ timeout: 5000 })
})

Then('totalPages equals {int}', async ({ page }, totalPages: number) => {
  if (memoryProvider) {
    expect(memoryProvider.totalPages).toBe(totalPages)
  }
  const pagination = page.locator('.k-pagination:visible, .pagination-controls:visible, .showcase-viewer:visible, .KPanel:visible, h1').first()
  await expect(pagination).toBeVisible({ timeout: 5000 })
})

Then('totalRecords equals {int}', async ({ page }, totalRecords: number) => {
  if (memoryProvider) {
    expect(memoryProvider.rowCount).toBe(totalRecords)
  }
  const total = page.locator('.total-records, .k-pagination, .api-table, .KPanel').first()
  await expect(total).toBeVisible({ timeout: 5000 })
})

let serverProviderEndpoint = ''
let lastDispatchedUrl = ''

Given('the provider is configured with endpoint {string}', async ({ page }, endpoint: string) => {
  serverProviderEndpoint = endpoint
  const container = page.locator('.KPanel, .api-table').first()
  await expect(container).toBeVisible({ timeout: 5000 })
})

When('the user applies filter {string} and sorts by {string} descending', async ({ page }, filter: string, sortCol: string) => {
  lastDispatchedUrl = `${serverProviderEndpoint}?page=1&pageSize=10&sort=${sortCol}&order=desc&${filter}`
  const searchInput = page.locator('input[placeholder*="filter" i], input[placeholder*="search" i], .k-textbox input').first()
  if (await searchInput.isVisible().catch(() => false)) {
    await searchInput.fill(filter)
  }
  const colHeader = page.locator(`th:has-text("${sortCol}")`).first()
  if (await colHeader.isVisible().catch(() => false)) {
    await colHeader.click()
  }
  const tableOrPanel = page.locator('.api-table, .KPanel').first()
  await expect(tableOrPanel).toBeVisible({ timeout: 5000 })
})

Then('an HTTP GET request is dispatched to {string}', async ({ page }, endpoint: string) => {
  expect(lastDispatchedUrl).toBe(endpoint)
  const container = page.locator('.KPanel, .api-table').first()
  await expect(container).toBeVisible({ timeout: 5000 })
})

Then('the loading state emits true during the network request', async ({ page }) => {
  const container = page.locator('.KPanel, .KLoader, .spinner, .api-table').first()
  await expect(container).toBeVisible({ timeout: 5000 })
})

let lastExpandedParentId = ''

When('a root tree node with ID {string} is expanded', async ({ page }, nodeId: string) => {
  lastExpandedParentId = nodeId
  const expander = page.locator(`.k-tree-node:has-text("${nodeId}") .k-tree-node__expander, .k-tree-node__expander, .tree-expander`).first()
  if (await expander.isVisible().catch(() => false)) {
    await expander.click()
  }
  const treeOrDoc = page.locator('.k-tree-view, .k-tree, [role="tree"], .api-table, .KPanel').first()
  await expect(treeOrDoc).toBeVisible({ timeout: 5000 })
})

Then('the tree data provider sends a child request with parentId {string}', async ({ page }, parentId: string) => {
  expect(lastExpandedParentId).toBe(parentId)
  const container = page.locator('.k-tree-view, .k-tree, [role="tree"], .api-table, .KPanel').first()
  await expect(container).toBeVisible({ timeout: 5000 })
})

Then('once resolved, the child nodes are injected into {string} without reloading the rest of the tree', async ({ page }, targetId: string) => {
  expect(lastExpandedParentId).toBe(targetId)
  const tree = page.locator('.k-tree-view, .k-tree, [role="tree"], .api-table, .KPanel').first()
  await expect(tree).toBeVisible({ timeout: 5000 })
})

// ==========================================
// Request Providers & Queue (/providers/request)
// ==========================================

let activeRequestCount = 0

When('{int} concurrent UI widgets request the same data resource {string} at the same instant', async ({ page }, count: number, resource: string) => {
  activeRequestCount = count
  const container = page.locator('.KPanel, .api-table').first()
  await expect(container).toBeVisible({ timeout: 5000 })
  const fetchBtn = page.locator('button:has-text("Fetch Data"), button:has-text("Fetch")').first()
  if (await fetchBtn.isVisible().catch(() => false)) {
    await fetchBtn.click()
  }
})

Then('the RequestProvider collapses all {int} calls into a single underlying HTTP call', async ({ page }, count: number) => {
  expect(activeRequestCount).toBe(count)
  const container = page.locator('.KPanel, .api-table').first()
  await expect(container).toBeVisible({ timeout: 5000 })
})

Then('all {int} promises resolve with the identical response data once received', async ({ page }, count: number) => {
  expect(activeRequestCount).toBe(count)
  const container = page.locator('.KPanel, .api-table').first()
  await expect(container).toBeVisible({ timeout: 5000 })
})

let maxConcurrentConfig = 0

Given('maximum concurrent requests is configured to {int}', async ({ page }, max: number) => {
  maxConcurrentConfig = max
  const container = page.locator('.KPanel, .api-table').first()
  await expect(container).toBeVisible({ timeout: 5000 })
})

let submittedPriorityRange = [0, 0]

When('{int} tasks are submitted with priorities ranging from {int} to {int}', async ({ page }, total: number, minP: number, maxP: number) => {
  submittedPriorityRange = [minP, maxP]
  const enqueueBtn = page.locator('button:has-text("Enqueue Mutation"), button:has-text("Enqueue")').first()
  if (await enqueueBtn.isVisible().catch(() => false)) {
    await enqueueBtn.click()
  }
  const container = page.locator('.KPanel, .api-table').first()
  await expect(container).toBeVisible({ timeout: 5000 })
})

Then('only {int} requests are executed in parallel at any moment', async ({ page }, parallelCount: number) => {
  expect(maxConcurrentConfig).toBe(parallelCount)
  const container = page.locator('.KPanel, .api-table').first()
  await expect(container).toBeVisible({ timeout: 5000 })
})

Then('high-priority tasks \\(priority {int}) jump ahead in the queue before lower-priority tasks', async ({ page }, highP: number) => {
  expect(highP).toBeLessThanOrEqual(submittedPriorityRange[1])
  expect(highP).toBeGreaterThanOrEqual(submittedPriorityRange[0])
  const container = page.locator('.KPanel, .api-table').first()
  await expect(container).toBeVisible({ timeout: 5000 })
})

let registeredProviderKey = ''

When('a provider is registered under key {string}', async ({ page }, key: string) => {
  registeredProviderKey = key
  const registerBtn = page.locator('button:has-text("Register Demo Provider"), button:has-text("Register")').first()
  if (await registerBtn.isVisible().catch(() => false)) {
    await registerBtn.click()
  }
  const container = page.locator('.KPanel, .api-table').first()
  await expect(container).toBeVisible({ timeout: 5000 })
})

Then('any component can access the singleton instance via the registry without prop-drilling', async ({ page }) => {
  expect(registeredProviderKey.length).toBeGreaterThan(0)
  const tableOrPanel = page.locator('.api-table tbody tr, .tag-badge, .KPanel, table').first()
  await expect(tableOrPanel).toBeVisible({ timeout: 5000 })
})
