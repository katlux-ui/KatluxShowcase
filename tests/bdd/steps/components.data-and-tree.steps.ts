import { createBdd } from 'playwright-bdd'
import { expect } from '@playwright/test'
import type { DataTable } from './components.steps'

const { Given, When, Then } = createBdd()

// ==========================================
// Data Display Components (/components/datatable, dataIterator, gantt)
// ==========================================

// From: docs/features/components/data-display.feature:12:5
Given('the datatable is bound to a client-side provider with visible fields {string}, {string}, and {string}', async ({ page }, arg: string, arg1: string, arg2: string) => {
	const table = page.locator('.k-datatable, table, .KDatatable').first()
	await expect(table).toBeVisible({ timeout: 5000 })
	for (const field of [arg, arg1, arg2]) {
		await expect(page.locator(`th:has-text("${field}"), .k-header:has-text("${field}"), :text("${field}")`).first()).toBeVisible({ timeout: 5000 })
	}
})

// From: docs/features/components/data-display.feature:13:5
When('the user types {string} into the name search filter', async ({ page }, arg: string) => {
	const searchInput = page.locator('.showcase-viewer input[placeholder*="name" i], .k-textbox input:visible, input[placeholder*="name" i]:visible, input[placeholder*="search" i]:not(.mobile-search-input):visible').first()
	await expect(searchInput).toBeVisible({ timeout: 5000 })
	await searchInput.fill(arg)
})

// From: docs/features/components/data-display.feature:14:5
Then('the datatable updates to show only rows matching {string}', async ({ page }, arg: string) => {
	const viewer = page.locator('.showcase-viewer:has-text("Datatable with client side data provider")').first()
	const rows = viewer.locator('.k-datatable tbody tr, table tbody tr')
	await expect(rows.first()).toContainText(arg, { timeout: 5000 })
	const count = await rows.count()
	expect(count).toBeGreaterThan(0)
	for (let i = 0; i < count; i++) {
		await expect(rows.nth(i)).toContainText(arg)
	}
})

// From: docs/features/components/data-display.feature:15:5
Then('the filtered count badge updates accordingly', async ({ page }) => {
	const badge = page.locator(':text("Filtered:"), .count-badge, .total-count, span:has-text("Filtered")').first()
	await expect(badge).toBeVisible({ timeout: 5000 })
	await expect(badge).toHaveText(/\d+/)
})

// From: docs/features/components/data-display.feature:16:5
When('the user clicks the {string} column header to sort ascending', async ({ page }, arg: string) => {
	const viewer = page.locator('.showcase-viewer:has-text("Datatable with client side data provider")').first()
	const header = viewer.locator(`th:has-text("${arg}"), .k-datatable-header:has-text("${arg}"), [role="columnheader"]:has-text("${arg}")`).first()
	await expect(header).toBeVisible({ timeout: 5000 })
	await header.click()
})

// From: docs/features/components/data-display.feature:17:5
Then('the rows are sorted alphabetically by name', async ({ page }) => {
	const viewer = page.locator('.showcase-viewer:has-text("Datatable with client side data provider")').first()
	const headers = await viewer.locator('thead th').allInnerTexts()
	const nameIdx = headers.findIndex((h) => /name/i.test(h))
	const colIndex = nameIdx >= 0 ? nameIdx + 1 : 2
	const nameCells = viewer.locator(`.k-datatable tbody tr td:nth-child(${colIndex}), table tbody tr td:nth-child(${colIndex})`)
	await expect(nameCells.first()).toBeVisible({ timeout: 5000 })
	const count = await nameCells.count()
	expect(count).toBeGreaterThan(1)
	const names: string[] = []
	for (let i = 0; i < Math.min(count, 10); i++) {
		names.push((await nameCells.nth(i).innerText()).trim())
	}
	const sorted = [...names].sort((a, b) => a.localeCompare(b))
	expect(names).toEqual(sorted)
})

// From: docs/features/components/data-display.feature:18:5
When('the user clicks the Next Page button on the datatable pagination controls', async ({ page }) => {
	const input = page.locator('.showcase-viewer input[placeholder*="name" i]').first()
	await expect(input).toBeVisible({ timeout: 5000 })
	await input.fill('')
	await page.waitForTimeout(600)
	const nextBtn = page.locator('.k-pagination .nav-next .KButton, .k-pagination .nav-next a, .k-pagination .nav-next button, .k-pagination [aria-label*="Next" i], .nav-next *').first()
	await expect(nextBtn).toBeVisible({ timeout: 10000 })
	await nextBtn.click()
})

// From: docs/features/components/data-display.feature:19:5
Then('the datatable transitions to page {int}', async ({ page }, arg: number) => {
	const activePage = page.locator(`.k-pagination .is-active, .k-pagination .active, .k-pagination .KButton:has-text("${arg}"), .k-pagination :text("${arg}")`).first()
	await expect(activePage).toBeVisible({ timeout: 5000 })
})

let expectedDatatableBulkActions: string[] = []

// From: docs/features/components/data-display.feature:22:5
Given('the datatable has row actions [{string}, {string}] and bulk actions [{string}, {string}]', async ({ page }, arg: string, arg1: string, arg2: string, arg3: string) => {
	if (!page.url().includes('/components/datatable')) {
		await page.goto('/components/datatable')
	}
	const viewer = page.locator('.showcase-viewer:has-text("Datatable with client side data provider")').first()
	const datatable = viewer.locator('.k-datatable').first()
	await expect(datatable).toBeVisible({ timeout: 10000 })
	for (const rowAction of [arg, arg1]) {
		await expect(datatable.locator(`td.rowAction button[aria-label="${rowAction}"], td.rowAction button:has-text("${rowAction}")`).first()).toBeVisible({ timeout: 5000 })
	}
	expectedDatatableBulkActions = [arg2, arg3]
	await expect(datatable.locator(`.k-bulk-actions button[aria-label="${arg2}"], .k-bulk-actions button:has-text("${arg2}")`).first()).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/data-display.feature:23:5
When('the user selects rows {int} and {int} using row checkboxes', async ({ page }, arg: number, arg1: number) => {
	const viewer = page.locator('.showcase-viewer:has-text("Datatable with client side data provider")').first()
	const checkBoxes = viewer.locator('.k-datatable tbody tr td.check-cell .KCheckbox, .k-datatable tbody tr td.check')
	await expect(checkBoxes.first()).toBeVisible({ timeout: 10000 })
	await checkBoxes.nth(arg - 1).click({ force: true })
	await checkBoxes.nth(arg1 - 1).click({ force: true })
})

// From: docs/features/components/data-display.feature:24:5
Then('the bulk action toolbar becomes enabled', async ({ page }) => {
	const viewer = page.locator('.showcase-viewer:has-text("Datatable with client side data provider")').first()
	const bulkToolbar = viewer.locator('.k-datatable .bulk-actions, .k-bulk-actions, .bulk-actions').first()
	await expect(bulkToolbar).toBeVisible({ timeout: 5000 })
	const bulkBtn = bulkToolbar.locator('button:not([disabled])').first()
	await expect(bulkBtn).toBeEnabled({ timeout: 5000 })
	for (const bulkAction of expectedDatatableBulkActions) {
		const actionBtn = bulkToolbar.locator(`button[aria-label="${bulkAction}"], button:has-text("${bulkAction}")`).first()
		await expect(actionBtn).toBeVisible({ timeout: 5000 })
		await expect(actionBtn).toBeEnabled({ timeout: 5000 })
	}
})

let lastRowActionLog = ''

// From: docs/features/components/data-display.feature:25:5
When('the user clicks the {string} row action on row {int}', async ({ page }, arg: string, arg1: number) => {
	lastRowActionLog = ''
	const onConsole = async (msg: any) => {
		const text = msg.text()
		if (new RegExp(arg, 'i').test(text) || /edit|delete/i.test(text)) {
			const args = await Promise.all(msg.args().map((a: any) => a.jsonValue().catch(() => a.toString())))
			lastRowActionLog = JSON.stringify(args)
		}
	}
	page.on('console', onConsole)
	const rowAction = page.locator(`.k-datatable tbody tr:nth-child(${arg1}) td.actions-cell button[aria-label="${arg}"], .k-datatable tbody tr:nth-child(${arg1}) td.actions-cell button:has-text("${arg}"), .k-datatable tbody tr:nth-child(${arg1}) td.rowAction button[aria-label="${arg}"], .k-datatable tbody tr:nth-child(${arg1}) td.rowAction button:has-text("${arg}")`).first()
	await expect(rowAction).toBeVisible({ timeout: 5000 })
	await rowAction.click()
	await page.waitForTimeout(150)
	page.off('console', onConsole)
})

// From: docs/features/components/data-display.feature:26:5
Then('a confirmation trigger or handler event is fired with row {int}\'s entity', async ({ page }, arg: number) => {
	const rowCells = page.locator(`.k-datatable tbody tr:nth-child(${arg}) td`)
	const cellTexts = (await rowCells.allInnerTexts()).map(t => t.trim()).filter(Boolean)
	expect(cellTexts.length).toBeGreaterThan(0)
	expect(lastRowActionLog.length).toBeGreaterThan(0)
	expect(cellTexts.some(cell => lastRowActionLog.includes(cell))).toBe(true)
})

// From: docs/features/components/data-display.feature:33:5
Given('a KDataIterator is bound to a provider with {int} items', async ({ page }, arg: number) => {
	const iterator = page.locator('.k-data-iterator, .KDataIterator').first()
	await expect(iterator).toBeVisible({ timeout: 5000 })
	await expect(iterator.locator('.k-data-item')).toHaveCount(arg, { timeout: 10000 })
})

// From: docs/features/components/data-display.feature:34:5
When('the user selects grid view with {int} columns', async ({ page }, arg: number) => {
	const iterator = page.locator('.k-data-iterator, .KDataIterator').first()
	const gridBtn = iterator.locator('button[aria-label*="grid" i], button:has-text("Grid")').first()
	await expect(gridBtn).toBeVisible({ timeout: 5000 })
	await gridBtn.click()
	await expect(iterator).toHaveClass(/is-grid/, { timeout: 5000 })
	await expect(iterator).toHaveCSS('--k-data-iterator-columns', String(arg))
	const itemsContainer = iterator.locator('.k-data-iterator-items.is-grid').first()
	await expect(itemsContainer).toHaveCSS('display', 'grid')
})

// From: docs/features/components/data-display.feature:35:5
Then('{int} item cards are rendered matching the scoped slot template', async ({ page }, arg: number) => {
	const iterator = page.locator('.k-data-iterator, .KDataIterator').first()
	const cards = iterator.locator('.k-data-item, .card, .item')
	await expect(cards.first()).toBeVisible({ timeout: 5000 })
	expect(await cards.count()).toBe(arg)
})

// From: docs/features/components/data-display.feature:36:5
Then('built-in pagination or infinite scrolling allows navigation through remaining pages', async ({ page }) => {
	const pagination = page.locator('.k-data-iterator .k-pagination, .k-data-iterator .infinite-scroll-trigger').first()
	await expect(pagination).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/data-display.feature:43:5
When('the Gantt chart renders with tasks and dependencies', async ({ page }) => {
	const gantt = page.locator('.KGantt, .k-gantt').first()
	await expect(gantt).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/data-display.feature:44:5
Then('tasks are rendered as horizontal bars along the timeline axis', async ({ page }) => {
	const bars = page.locator('.KGantt .gantt-bar, .KGantt .k-gantt-task, .KGantt [class*="task-bar"]')
	await expect(bars.first()).toBeVisible({ timeout: 5000 })
	expect(await bars.count()).toBeGreaterThan(0)
	const box = await bars.first().boundingBox()
	expect(box).not.toBeNull()
	expect(box!.width).toBeGreaterThan(box!.height)
})

// From: docs/features/components/data-display.feature:45:5
Then('dependency connector lines link parent tasks to dependent child tasks', async ({ page }) => {
	const links = page.locator('.KGantt svg path, .KGantt svg line, .KGantt .gantt-grid-line').first()
	await expect(links).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/data-display.feature:46:5
When('the user switches timeline zoom from {string} to {string}', async ({ page }, arg: string, arg1: string) => {
	const gantt = page.locator('.KGantt').first()
	await expect(gantt).toBeVisible({ timeout: 5000 })
	const rulerBefore = await gantt.locator('.gantt-ruler').first().innerText()
	const btnLabel = /week/i.test(arg1) && !/week/i.test(arg) ? 'Zoom Out' : 'Zoom In'
	const zoomBtn = page.locator(`button:has-text("${btnLabel}")`).first()
	await expect(zoomBtn).toBeVisible({ timeout: 5000 })
	await zoomBtn.click()
	await expect.poll(async () => await gantt.locator('.gantt-ruler').first().innerText(), { timeout: 5000 }).not.toBe(rulerBefore)
})

// From: docs/features/components/data-display.feature:47:5
Then('the time header scale adjusts to weekly intervals', async ({ page }) => {
	const scaleHeader = page.locator('.KGantt .gantt-ruler').first()
	await expect(scaleHeader).toBeVisible({ timeout: 5000 })
	await expect(scaleHeader).toHaveText(/\S+/)
})

// ==========================================
// Hierarchical Data Components (/components/tree, treeview, treepicker)
// ==========================================

// From: docs/features/components/hierarchical-data.feature:12:5
Given('a hierarchical tree with nested nodes is displayed', async ({ page }) => {
	const tree = page.locator('.KTree, .k-tree, .k-tree-view, [role="tree"]').first()
	await expect(tree).toBeVisible({ timeout: 5000 })
})

let treeExpandedCountBeforeCollapse = 0

// From: docs/features/components/hierarchical-data.feature:13:5
When('the user clicks the expand chevron on the root node {string}', async ({ page }, arg: string) => {
	const firstTree = page.locator('.KTree').first()
	const node = firstTree.locator(`[role="treeitem"]:has-text("${arg}")`).first()
	await expect(node).toBeVisible({ timeout: 5000 })
	const chevron = node.locator('.tree-toggle').first()
	await expect(chevron).toBeVisible({ timeout: 5000 })
	await chevron.click()
})

// From: docs/features/components/hierarchical-data.feature:14:5
Then('the child nodes {string} and {string} become visible', async ({ page }, arg: string, arg1: string) => {
	const firstTree = page.locator('.KTree').first()
	const expanded = firstTree.locator('[role="treeitem"][aria-expanded="true"]')
	await expect(expanded.first()).toBeVisible({ timeout: 5000 })
	await expect(firstTree.locator(`[role="treeitem"]:has-text("${arg}")`).first()).toBeVisible({ timeout: 5000 })
	await expect(firstTree.locator(`[role="treeitem"]:has-text("${arg1}")`).first()).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/hierarchical-data.feature:15:5
When('the user clicks the chevron again', async ({ page }) => {
	const firstTree = page.locator('.KTree').first()
	treeExpandedCountBeforeCollapse = await firstTree.locator('[role="treeitem"][aria-expanded="true"]').count()
	const chevron = firstTree.locator('[role="treeitem"][aria-expanded="true"] .tree-toggle').first()
	await expect(chevron).toBeVisible({ timeout: 5000 })
	await chevron.click()
})

// From: docs/features/components/hierarchical-data.feature:16:5
Then('the child nodes are collapsed and hidden', async ({ page }) => {
	const firstTree = page.locator('.KTree').first()
	await expect.poll(async () => {
		return await firstTree.locator('[role="treeitem"][aria-expanded="true"]').count()
	}, { timeout: 5000 }).toBeLessThan(treeExpandedCountBeforeCollapse)
})

// From: docs/features/components/hierarchical-data.feature:23:5
When('the multi-column TreeView renders', async ({ page }) => {
	const treeview = page.locator('.KTreeView, .k-treeview, .k-tree-view, table, [role="treegrid"]').first()
	await expect(treeview).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/hierarchical-data.feature:24:5
Then('columns for {string}, {string}, {string}, and {string} are aligned in grid rows', async ({ page }, arg: string, arg1: string, arg2: string, arg3: string) => {
	for (const col of [arg, arg1, arg2, arg3]) {
		const firstWord = col.split(' ')[0]
		await expect(page.locator(`th:has-text("${col}"), th:has-text("${firstWord}"), .header-cell:has-text("${firstWord}"), :text("${firstWord}")`).first()).toBeVisible({ timeout: 5000 })
	}
})

// From: docs/features/components/hierarchical-data.feature:25:5
When('the user checks the checkbox on {string}', async ({ page }, arg: string) => {
	const tree = page.locator('.KTreeView').first()
	const row = tree.locator(`tbody tr:has-text("${arg}")`).first()
	await expect(row).toBeVisible({ timeout: 5000 })
	const cb = row.locator('.KCheckbox').first()
	await expect(cb).toBeVisible({ timeout: 5000 })
	await cb.click({ force: true })
})

// From: docs/features/components/hierarchical-data.feature:26:5
Then('all descendant files under {string} are automatically cascade-selected', async ({ page }, arg: string) => {
	const tree = page.locator('.KTreeView').first()
	const parentRow = tree.locator(`tbody tr:has-text("${arg}")`).first()
	await expect(parentRow.locator('.KCheckbox').first()).toHaveAttribute('aria-checked', 'true', { timeout: 5000 })
	const checkedBoxes = tree.locator('.KCheckbox[aria-checked="true"]')
	await expect(checkedBoxes).toHaveCount(4, { timeout: 5000 })
})

// From: docs/features/components/hierarchical-data.feature:27:5
Then('the intermediate parent displays an indeterminate checkbox state', async ({ page }) => {
	const tree = page.locator('.KTreeView').first()
	const indeterminateCheckboxes = tree.locator('.KCheckbox[aria-checked="mixed"]')
	await expect(indeterminateCheckboxes.first()).toBeVisible({ timeout: 5000 })
	expect(await indeterminateCheckboxes.count()).toBeGreaterThanOrEqual(1)
})

// From: docs/features/components/hierarchical-data.feature:34:5
When('the user clicks the TreePicker trigger input', async ({ page }) => {
	const trigger = page.locator('main .KCombobox [role="combobox"]').first()
	await expect(trigger).toBeVisible({ timeout: 5000 })
	await trigger.click()
})

// From: docs/features/components/hierarchical-data.feature:35:5
Then('a floating dropdown containing the hierarchical tree structure opens', async ({ page }) => {
	const dropdown = page.locator('.KTreePicker__tree-container:visible').first()
	await expect(dropdown).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/hierarchical-data.feature:36:5
When('the user expands {string} and clicks {string}', async ({ page }, arg: string, arg1: string) => {
	const tree = page.locator('.KTreePicker__tree-container .KTree').first()
	await expect(tree).toBeVisible({ timeout: 5000 })
	const parentItem = tree.locator(`[role="treeitem"]:has-text("${arg}")`).first()
	await expect(parentItem).toBeVisible({ timeout: 5000 })
	if ((await parentItem.getAttribute('aria-expanded')) === 'false') {
		await parentItem.locator('.tree-toggle').first().click()
	}
	const childItem = tree.locator(`[role="treeitem"]:has-text("${arg1}")`).first()
	await expect(childItem).toBeVisible({ timeout: 5000 })
	await childItem.click()
})

// From: docs/features/components/hierarchical-data.feature:37:5
Then('the dropdown closes', async ({ page }) => {
	const dropdown = page.locator('.KTreePicker__tree-container:visible')
	await expect(dropdown).toHaveCount(0, { timeout: 5000 })
})

// From: docs/features/components/hierarchical-data.feature:38:5
Then('the input display shows {string}', async ({ page }, arg: string) => {
	const display = page.locator('main .KCombobox .KCombobox__selected-content').first()
	await expect(display).toBeVisible({ timeout: 5000 })
	await expect(display).toContainText(arg)
})

// From: docs/features/components/hierarchical-data.feature:39:5
Then('the modelValue binds the selected node identifier', async ({ page }) => {
	const modelDisplay = page.locator('.selected-output').first()
	await expect(modelDisplay).toBeVisible({ timeout: 5000 })
	await expect(modelDisplay).not.toContainText('None')
})

// Keep TypeScript type referenced cleanly
export type _BddDataTableRef = DataTable

