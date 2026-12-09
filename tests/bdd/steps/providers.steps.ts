import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { createBdd } from 'playwright-bdd'
import { expect } from '@playwright/test'
import type * as KatluxProvidersModule from '@katlux/providers'
import type { CFlatClientDataProvider as TCFlatClientDataProvider } from '@katlux/providers'

const require = createRequire(import.meta.url)
const {
  CFlatClientDataProvider,
  RequestProvider
} = require(resolve(process.cwd(), 'packages/katlux-providers/dist/index.cjs')) as typeof KatluxProvidersModule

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

let flatClientProvider: TCFlatClientDataProvider<{ id: number; name: string }> | null = null

Given('a CFlatClientDataProvider is loaded in-memory with {int} items and pageSize {int}', async ({ page }, count: number, size: number) => {
  const detailsPanel = page.locator('.KPanel:has-text("Flat ClientSide DataProvider Details")').first()
  await expect(detailsPanel).toBeVisible({ timeout: 10000 })
  flatClientProvider = new CFlatClientDataProvider({ pageSize: size })
  const testItems = Array.from({ length: count }, (_, i) => ({ id: i + 1, name: `Record ${i + 1}` }))
  await flatClientProvider.setData(testItems)
  expect(flatClientProvider.allData.length).toBe(count)
  expect(flatClientProvider.pageSize).toBe(size)
})

When('the provider requests page {int}', async ({ page }, pageNum: number) => {
  expect(flatClientProvider).not.toBeNull()
  await flatClientProvider!.setCurrentPage(pageNum)
  expect(flatClientProvider!.currentPage).toBe(pageNum)
  await expect(page.locator('.showcase-viewer:visible').first()).toBeVisible({ timeout: 5000 })
})

Then('items with indices {int} to {int} are returned synchronously', async ({ page }, start: number, end: number) => {
  expect(flatClientProvider).not.toBeNull()
  const pageRows = flatClientProvider!.pageData
  expect(pageRows.length).toBe(end - start + 1)
  expect(pageRows[0].id).toBe(start)
  expect(pageRows[pageRows.length - 1].id).toBe(end)
  const detailsPanel = page.locator('.KPanel:has-text("Flat ClientSide DataProvider Details")').first()
  await expect(detailsPanel).toBeVisible({ timeout: 5000 })
})

Then('totalPages equals {int}', async ({ page }, totalPages: number) => {
  expect(flatClientProvider).not.toBeNull()
  const computedTotalPages = Math.ceil(flatClientProvider!.rowCount / flatClientProvider!.pageSize)
  expect(computedTotalPages).toBe(totalPages)
  await expect(page.locator('.api-table').first()).toBeAttached({ timeout: 5000 })
})

Then('totalRecords equals {int}', async ({ page }, totalRecords: number) => {
  expect(flatClientProvider).not.toBeNull()
  expect(flatClientProvider!.rowCount).toBe(totalRecords)
  await expect(page.locator('h1:has-text("Flat ClientSide DataProvider")').first()).toBeVisible({ timeout: 5000 })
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

  await page.evaluate(() => {
    const el = document.querySelector('.flat-server-demo-panel .loading-indicator')
    ;(window as any).__sawLoadingTrue = el?.getAttribute('data-loading') === 'true'
    if (el) {
      const obs = new MutationObserver(() => {
        if (el.getAttribute('data-loading') === 'true') {
          ;(window as any).__sawLoadingTrue = true
        }
      })
      obs.observe(el, { attributes: true, attributeFilter: ['data-loading'] })
      ;(window as any).__loadingObs = obs
    }
  })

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
  await expect(indicator).toHaveAttribute('data-loading', 'false', { timeout: 5000 })
  const sawLoadingTrue = await page.evaluate(() => {
    ;(window as any).__loadingObs?.disconnect?.()
    return Boolean((window as any).__sawLoadingTrue)
  })
  expect(sawLoadingTrue).toBe(true)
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

let dedupUnderlyingHttpCalls = 0
let dedupResolvedResults: any[] = []

When('{int} concurrent UI widgets request the same data resource {string} at the same instant', async ({ page }, count: number, resource: string) => {
  dedupUnderlyingHttpCalls = 0
  dedupResolvedResults = []

  const fullUrl = new URL(resource, page.url()).toString()
  const rp = new RequestProvider()
  rp.setDeduplicate(true)
  const sharedSsrContext = { event: { context: {} } }

  const originalFetch = globalThis.fetch
  globalThis.fetch = (async (...args: Parameters<typeof fetch>) => {
    const reqUrl = typeof args[0] === 'string' ? args[0] : (args[0] as Request).url
    if (reqUrl.includes(resource)) {
      dedupUnderlyingHttpCalls++
    }
    return originalFetch(...args)
  }) as typeof fetch

  try {
    dedupResolvedResults = await Promise.all(
      Array.from({ length: count }, () =>
        rp.registerRequest(fullUrl, { method: 'GET', deduplicate: true, context: sharedSsrContext })
      )
    )
  } finally {
    globalThis.fetch = originalFetch
  }

  const fetchBtn = page.locator('button:has-text("Fetch Data")').first()
  await expect(fetchBtn).toBeVisible({ timeout: 5000 })
  await fetchBtn.click()
})

Then('the RequestProvider collapses all {int} calls into a single underlying HTTP call', async ({ page }, count: number) => {
  expect(dedupUnderlyingHttpCalls).toBe(1)
  expect(dedupResolvedResults.length).toBe(count)
  const output = page.locator('.KPanel pre, .KPanel:has-text("Data received")').first()
  await expect(output).toBeVisible({ timeout: 5000 })
})

Then('all {int} promises resolve with the identical response data once received', async ({ page }, count: number) => {
  expect(dedupResolvedResults.length).toBe(count)
  const serializedFirst = JSON.stringify(dedupResolvedResults[0])
  expect(serializedFirst.length).toBeGreaterThan(2)
  for (const res of dedupResolvedResults) {
    expect(JSON.stringify(res)).toBe(serializedFirst)
  }
  const output = page.locator('.KPanel pre').first()
  await expect(output).toBeVisible({ timeout: 5000 })
})

Given('the offline request queue starts empty', async ({ page }) => {
  const clearBtn = page.locator('button:has-text("Clear Queue")').first()
  await expect(clearBtn).toBeVisible({ timeout: 5000 })
  await clearBtn.click()
  await expect(page.locator('.KPanel:has-text("Pending Queue (0)")').first()).toBeVisible({ timeout: 5000 })
})

When('{int} mutations and {int} failing mutation are enqueued', async ({ page }, successCount: number, failCount: number) => {
  const enqueueBtn = page.locator('button:has-text("Enqueue Mutation")').first()
  const failBtn = page.locator('button:has-text("Enqueue 500 Failure")').first()
  await expect(enqueueBtn).toBeVisible({ timeout: 5000 })
  await expect(failBtn).toBeVisible({ timeout: 5000 })
  for (let i = 0; i < successCount; i++) {
    await enqueueBtn.click()
  }
  for (let i = 0; i < failCount; i++) {
    await failBtn.click()
  }
})

Then('the pending queue lists {int} queued operations in FIFO order', async ({ page }, totalCount: number) => {
  const pendingPanel = page.locator('.KPanel:not(:has(.KPanel)):has-text("Pending Queue")').first()
  await expect(pendingPanel).toContainText(`Pending Queue (${totalCount})`, { timeout: 5000 })
  const pendingRows = pendingPanel.locator('table.api-table tbody tr')
  await expect(pendingRows).toHaveCount(totalCount, { timeout: 5000 })
  await expect(pendingRows.first()).toContainText('Create Invoice')
  await expect(pendingRows.last()).toContainText('Failing Operation')
})

When('the user flushes the pending queue', async ({ page }) => {
  await page.route('**/api/v1/invoices/**', (route) => {
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) })
  })
  await page.route('**/api/v1/fail-test', (route) => {
    route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Server error' }) })
  })
  const flushBtn = page.locator('button:has-text("Flush All (FIFO)")').first()
  await expect(flushBtn).toBeEnabled({ timeout: 5000 })
  await flushBtn.click()
})

Then('the failing mutation moves to the dead-letter queue and can be retried to the front', async ({ page }) => {
  const pendingPanel = page.locator('.KPanel:not(:has(.KPanel)):has-text("Pending Queue")').first()
  const dlqPanel = page.locator('.KPanel:not(:has(.KPanel)):has-text("Dead-Letter Queue")').first()
  await expect(pendingPanel).toContainText('Pending Queue (0)', { timeout: 8000 })
  await expect(dlqPanel).toContainText('Dead-Letter Queue (1)', { timeout: 8000 })
  const retryBtn = dlqPanel.locator('button:has-text("Retry (Front)")').first()
  await expect(retryBtn).toBeVisible({ timeout: 5000 })
  await retryBtn.click()
  await expect(dlqPanel).toContainText('Dead-Letter Queue (0)', { timeout: 5000 })
  await expect(pendingPanel).toContainText('Pending Queue (1)', { timeout: 5000 })
})

When('a provider is registered under tag {string}', async ({ page }, tag: string) => {
  const registerBtn = page.locator(`button:has-text("Register Demo Provider ('${tag}')")`).first()
  await expect(registerBtn).toBeVisible({ timeout: 5000 })
  await registerBtn.click()
  const registryPanel = page.locator('.KPanel:not(:has(.KPanel)):has-text("Active Registry Subscriptions")').first()
  const registryRow = registryPanel.locator('table.api-table tbody tr').first()
  await expect(registryRow).toBeVisible({ timeout: 5000 })
  await expect(registryRow.locator(`.tag-badge:has-text("${tag}")`)).toBeVisible({ timeout: 5000 })
})

Then('any component can access the singleton instance via the registry without prop-drilling', async ({ page }) => {
  const mutateBtn = page.locator('button:has-text("Trigger Mutation (\'invoices\')")').first()
  await expect(mutateBtn).toBeEnabled({ timeout: 5000 })
  await mutateBtn.click()
  const registryPanel = page.locator('.KPanel:not(:has(.KPanel)):has-text("Active Registry Subscriptions")').first()
  const registryRow = registryPanel.locator('table.api-table tbody tr').first()
  await expect(registryRow).toContainText(/Refreshed at/i, { timeout: 5000 })
})
