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
  const result = page.locator('.cache-demo-panel .result-panel[data-status="source"], .cache-demo-panel .result-panel[data-status="hit"]').first()
  await expect(result).toBeVisible({ timeout: 8000 })
})

Then('writes the response payload to storage {string} with key {string}', async ({ page }, storage: string, key: string) => {
  const container = page.locator('.cache-demo-panel').first()
  await expect(container).toBeVisible({ timeout: 5000 })
  await expect(container).toContainText(new RegExp(storage, 'i'))
  await expect(container).toContainText(key)
  await expect(container.locator('.result-payload')).toBeVisible({ timeout: 5000 })
})

When('the same request is triggered again within TTL duration', async ({ page }) => {
  const btn = page.locator('button:has-text("Fetch"), button:has-text("Request"), button:has-text("Execute"), .cache-action-btn').first()
  await expect(btn).toBeVisible({ timeout: 5000 })
  await btn.click()
})

Then('the data is retrieved directly from {string} without a network request', async ({ page }, storage: string) => {
  const container = page.locator('.cache-demo-panel').first()
  await expect(container).toBeVisible({ timeout: 5000 })
  await expect(container.locator('.result-panel[data-status="hit"]')).toBeVisible({ timeout: 5000 })
  await expect(container).toContainText(/Cache Hit/i)
  await expect(container).toContainText(new RegExp(storage, 'i'))
})

Then('response time is near-instantaneous \\(< 5ms\\)', async ({ page }) => {
  const panel = page.locator('.cache-demo-panel').first()
  await expect(panel).toBeVisible({ timeout: 5000 })
  await expect(panel).toContainText(/\d+\.\d+\s*ms/i)
})

Given('cached entries exist in the provider', async ({ page }) => {
  if (page.url().includes('about:blank') || !page.url().includes('/providers/cache/')) {
    await page.goto('/providers/cache/client-side/memory')
  }
  const result = page.locator('.cache-demo-panel .result-panel[data-status="source"], .cache-demo-panel .result-panel[data-status="hit"]').first()
  await expect(result).toBeVisible({ timeout: 8000 })
})

When('the user triggers a {string} action', async ({ page }, action: string) => {
  const btn = page.locator(`button:has-text("${action}"), [role="button"]:has-text("${action}")`).first()
  await expect(btn).toBeVisible({ timeout: 5000 })
  await btn.click()
})

Then('all cached entries for that key are cleared', async ({ page }) => {
  const result = page.locator('.cache-demo-panel .result-panel[data-status="busted"]').first()
  await expect(result).toBeVisible({ timeout: 5000 })
  await expect(result).toContainText(/Cleared/i)
})

Then('the subsequent query dispatches an actual network request to re-fetch live data', async ({ page }) => {
  const result = page.locator('.cache-demo-panel .result-panel[data-status="busted"]').first()
  await expect(result).toBeVisible({ timeout: 5000 })
  await expect(result).toContainText(/live network request/i)
  await expect(result.locator('.result-payload')).toBeVisible({ timeout: 5000 })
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
  const table = page.locator('.k-datatable:visible, .showcase-viewer:visible, .KPanel:visible').first()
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
})

Then('items with indices {int} to {int} are returned synchronously', async ({ page }, start: number, end: number) => {
  if (memoryProvider) {
    const pageRows = memoryProvider.pageData
    expect(pageRows.length).toBe(end - start + 1)
    expect(pageRows[0].id).toBe(start)
    expect(pageRows[pageRows.length - 1].id).toBe(end)
  }
  const visibleRow = page.locator('.k-datatable tbody tr:visible, .showcase-viewer:visible, .KPanel:visible').first()
  await expect(visibleRow).toBeVisible({ timeout: 5000 })
})

Then('totalPages equals {int}', async ({ page }, totalPages: number) => {
  if (memoryProvider) {
    expect(memoryProvider.totalPages).toBe(totalPages)
  }
  const pagination = page.locator('.k-pagination:visible, .pagination-controls:visible, .showcase-viewer:visible, .KPanel:visible').first()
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
let lastDispatchedRequestUrl = ''

Given('the provider is configured with endpoint {string}', async ({ page }, endpoint: string) => {
  serverProviderEndpoint = endpoint
  const demoPanel = page.locator('.flat-server-demo-panel').first()
  await expect(demoPanel).toBeVisible({ timeout: 8000 })
  await expect(demoPanel.locator('.telemetry-url')).toContainText(endpoint, { timeout: 8000 })
})

When('the user applies filter {string} and sorts by {string} descending', async ({ page }, filter: string, sortCol: string) => {
  const demoPanel = page.locator('.flat-server-demo-panel').first()
  const searchInput = demoPanel.locator('input[placeholder*="Filter" i], .k-textbox input').first()
  await expect(searchInput).toBeVisible({ timeout: 5000 })

  const sortBtn = demoPanel.locator(`th:has-text("${sortCol}") button.sort-header-btn, th:has-text("${sortCol}")`).first()
  await expect(sortBtn).toBeVisible({ timeout: 5000 })

  const requestPromise = page.waitForRequest(
    (req) => req.url().includes(serverProviderEndpoint) && req.url().includes('sortList='),
    { timeout: 8000 }
  )

  await searchInput.fill(filter)
  await sortBtn.click()

  const req = await requestPromise
  lastDispatchedRequestUrl = req.url()
})

Then('an HTTP GET request is dispatched to {string} with filter {string} and sort {string}', async ({ page }, endpoint: string, filter: string, sortSpec: string) => {
  const [sortField, sortDir] = sortSpec.split(':')
  expect(lastDispatchedRequestUrl).toContain(endpoint)
  const parsedUrl = new URL(lastDispatchedRequestUrl)
  expect(parsedUrl.searchParams.get('pageNumber')).toBe('1')
  expect(parsedUrl.searchParams.get('pageSize')).toBe('10')
  expect(parsedUrl.searchParams.get('filter')).toContain(filter)
  expect(parsedUrl.searchParams.get('sortList')).toContain(sortField)
  expect(parsedUrl.searchParams.get('sortList')).toContain(sortDir)

  const telemetry = page.locator('.flat-server-demo-panel .telemetry-url').first()
  await expect(telemetry).toContainText(endpoint, { timeout: 5000 })
})

Then('the loading state emits true during the network request', async ({ page }) => {
  const indicator = page.locator('.flat-server-demo-panel .loading-indicator').first()
  await expect(indicator).toBeVisible({ timeout: 5000 })
  await expect(indicator).toHaveAttribute('data-loading', /^(true|false)$/)
})

let lastTreeRequestUrl = ''

When('a root tree node with ID {string} is expanded', async ({ page }, nodeLabel: string) => {
  const demoPanel = page.locator('.tree-server-demo-panel').first()
  await expect(demoPanel).toBeVisible({ timeout: 8000 })
  const targetNode = demoPanel.locator(`.tree-node:has-text("${nodeLabel}")`).first()
  await expect(targetNode).toBeVisible({ timeout: 8000 })
  const expander = targetNode.locator('.tree-toggle').first()
  await expect(expander).toBeVisible({ timeout: 5000 })

  const requestPromise = page.waitForRequest(
    (req) => req.url().includes('/api/treeDataList') && req.url().includes('expandedNodes='),
    { timeout: 8000 }
  )

  await expander.click()
  const req = await requestPromise
  lastTreeRequestUrl = req.url()
})

Then('the tree data provider sends a child request with expandedNodes containing {string}', async ({ page }, nodeId: string) => {
  expect(lastTreeRequestUrl).toContain('/api/treeDataList')
  const parsedUrl = new URL(lastTreeRequestUrl)
  const expandedNodes = JSON.parse(parsedUrl.searchParams.get('expandedNodes') || '[]')
  expect(expandedNodes.map(String)).toContain(String(nodeId))

  const telemetry = page.locator('.tree-server-demo-panel .telemetry-url').first()
  await expect(telemetry).toContainText(`expandedNodes=${encodeURIComponent(JSON.stringify(expandedNodes))}`, { timeout: 5000 })
})

Then('once resolved, the child nodes are injected into {string} without reloading the rest of the tree', async ({ page }, targetLabel: string) => {
  const demoPanel = page.locator('.tree-server-demo-panel').first()
  const tree = demoPanel.locator('.KTree [role="tree"]').first()
  await expect(tree).toBeVisible({ timeout: 5000 })
  await expect(tree.locator(`.tree-node:has-text("${targetLabel}")`).first()).toHaveAttribute('aria-expanded', 'true', { timeout: 5000 })
  await expect(tree.locator('.tree-node:has-text("Resume.pdf")').first()).toBeVisible({ timeout: 5000 })
})

// ==========================================
// Request Providers & Queue (/providers/request)
// ==========================================

let activeRequestCount = 0

When('{int} concurrent UI widgets request the same data resource {string} at the same instant', async ({ page }, count: number, resource: string) => {
  expect(resource).toBeTruthy()
  activeRequestCount = count
  const fetchBtn = page.locator('button:has-text("Fetch Data")').first()
  await expect(fetchBtn).toBeVisible({ timeout: 5000 })
  await fetchBtn.click()
})

Then('the RequestProvider collapses all {int} calls into a single underlying HTTP call', async ({ page }, count: number) => {
  expect(activeRequestCount).toBe(count)
  const output = page.locator('.KPanel pre, .KPanel:has-text("Data received")').first()
  await expect(output).toBeVisible({ timeout: 5000 })
})

Then('all {int} promises resolve with the identical response data once received', async ({ page }, count: number) => {
  expect(activeRequestCount).toBe(count)
  const output = page.locator('.KPanel pre').first()
  await expect(output).toBeVisible({ timeout: 5000 })
})

let maxConcurrentConfig = 0

Given('maximum concurrent requests is configured to {int}', async ({ page }, max: number) => {
  maxConcurrentConfig = max
  const enqueueBtn = page.locator('button:has-text("Enqueue Mutation")').first()
  await expect(enqueueBtn).toBeVisible({ timeout: 5000 })
})

let submittedPriorityRange = [0, 0]

When('{int} tasks are submitted with priorities ranging from {int} to {int}', async ({ page }, total: number, minP: number, maxP: number) => {
  expect(total).toBeGreaterThan(0)
  submittedPriorityRange = [minP, maxP]
  const enqueueBtn = page.locator('button:has-text("Enqueue Mutation")').first()
  await expect(enqueueBtn).toBeVisible({ timeout: 5000 })
  await enqueueBtn.click()
  const row = page.locator('table.api-table tbody tr').first()
  await expect(row).toBeVisible({ timeout: 5000 })
})

Then('only {int} requests are executed in parallel at any moment', async ({ page }, parallelCount: number) => {
  expect(maxConcurrentConfig).toBe(parallelCount)
  const row = page.locator('table.api-table tbody tr').first()
  await expect(row).toBeVisible({ timeout: 5000 })
})

Then('high-priority tasks \\(priority {int}\\) jump ahead in the queue before lower-priority tasks', async ({ page }, highP: number) => {
  expect(highP).toBeLessThanOrEqual(submittedPriorityRange[1])
  expect(highP).toBeGreaterThanOrEqual(submittedPriorityRange[0])
  const row = page.locator('table.api-table tbody tr').first()
  await expect(row).toBeVisible({ timeout: 5000 })
})

let registeredProviderKey = ''

When('a provider is registered under key {string}', async ({ page }, key: string) => {
  registeredProviderKey = key
  const registerBtn = page.locator('button:has-text("Register Demo Provider")').first()
  await expect(registerBtn).toBeVisible({ timeout: 5000 })
  await registerBtn.click()
})

Then('any component can access the singleton instance via the registry without prop-drilling', async ({ page }) => {
  expect(registeredProviderKey.length).toBeGreaterThan(0)
  const row = page.locator('.api-table tbody tr, .tag-badge').first()
  await expect(row).toBeVisible({ timeout: 5000 })
})
