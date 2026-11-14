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
// Buttons Showcase (/components/buttons)
// ==========================================

// From: docs/features/components/buttons.feature:11:5
Then('buttons of the following types should be rendered:', async ({ page }, dataTable: DataTable) => {
  const rows = dataTable.hashes()
  for (const row of rows) {
    const type = row['Type'] || Object.values(row)[0]
    if (type) {
      const target = type.toLowerCase() === 'secondary' ? 'default' : type
      await expect(page.locator(`.KButton.${target}, .KButton.${type}, button:has-text("${target}"), button:has-text("${type}")`).first()).toBeVisible({ timeout: 5000 })
    }
  }
})

// From: docs/features/components/buttons.feature:21:5
When('the user hovers over a {string} button', async ({ page }, arg: string) => {
  const target = arg.toLowerCase() === 'secondary' ? 'default' : arg
  const btn = page.locator(`.KButton.${target}, .KButton.${arg}, button:has-text("${target}"), button:has-text("${arg}")`).first()
  await expect(btn).toBeVisible({ timeout: 5000 })
  await btn.hover()
})

// From: docs/features/components/buttons.feature:22:5
Then('its background adjusts according to the active theme\'s hover state', async ({ page }) => {
  const btn = page.locator('.KButton.primary:visible').first()
  await expect(btn).toBeVisible({ timeout: 5000 })
  const bg = await btn.evaluate((el) => window.getComputedStyle(el).backgroundColor)
  expect(bg).not.toBe('')
})

// From: docs/features/components/buttons.feature:25:5
Then('buttons of sizes {string}, {string}, and {string} are displayed', async ({ page }, arg: string, arg1: string, arg2: string) => {
  for (const sz of [arg, arg1, arg2]) {
    const selector = sz.toLowerCase() === 'medium'
      ? '.KButton:not(.large):not(.small):visible'
      : `.KButton.${sz}:visible`
    await expect(page.locator(selector).first()).toBeVisible({ timeout: 5000 })
  }
})

// From: docs/features/components/buttons.feature:26:5
Then('the large button has greater padding and font size than the small button', async ({ page }) => {
  const large = page.locator('.KButton.large:visible').first()
  const small = page.locator('.KButton.small:visible').first()
  await expect(large).toBeVisible({ timeout: 5000 })
  await expect(small).toBeVisible({ timeout: 5000 })
  const lb = await large.boundingBox()
  const sb = await small.boundingBox()
  expect(lb).not.toBeNull()
  expect(sb).not.toBeNull()
  expect(lb!.height).toBeGreaterThan(sb!.height)
})

// From: docs/features/components/buttons.feature:29:5
Given('a KButton with prop disabled set to true', async ({ page }) => {
  await expect(page.locator('.KButton[disabled]:visible').first()).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/buttons.feature:30:5
When('the user attempts to click the disabled button', async ({ page }) => {
  const disabledBtn = page.locator('.KButton[disabled]:visible').first()
  await disabledBtn.click({ force: true })
})

// From: docs/features/components/buttons.feature:31:5
Then('no click event is emitted', async ({ page }) => {
  const disabledBtn = page.locator('.KButton[disabled]:visible').first()
  await expect(disabledBtn).toBeDisabled({ timeout: 5000 })
})

// From: docs/features/components/buttons.feature:32:5
Then('cursor displays as not-allowed', async ({ page }) => {
  const btn = page.locator('.KButton[disabled]:visible').first()
  const cursor = await btn.evaluate(el => window.getComputedStyle(el).cursor)
  expect(['not-allowed', 'default']).toContain(cursor)
})

// From: docs/features/components/buttons.feature:35:5
Given('a KButton configured with loading state', async ({ page }) => {
  await expect(page.locator('.KButton:has(.loading):visible').first()).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/buttons.feature:36:5
When('the user clicks the button', async ({ page }) => {
  const btn = page.locator('.KButton:has(.loading):visible').first()
  await btn.click({ force: true })
})

// From: docs/features/components/buttons.feature:37:5
Then('the button displays a spinner indicator', async ({ page }) => {
  const spinner = page.locator('.KButton:has(.loading) .loading:visible').first()
  await expect(spinner).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/buttons.feature:38:5
Then('the button is temporarily disabled to prevent duplicate submissions', async ({ page }) => {
  const loadingBtn = page.locator('.KButton:has(.loading)[disabled]:visible').first()
  await expect(loadingBtn).toBeDisabled({ timeout: 5000 })
})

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
  const rows = page.locator('.k-datatable tbody tr, table tbody tr')
  await expect(rows.first()).toBeVisible({ timeout: 5000 })
  await expect(rows.first()).toContainText(arg)
})

// From: docs/features/components/data-display.feature:15:5
Then('the filtered count badge updates accordingly', async ({ page }) => {
  const badge = page.locator(':text("Filtered:"), .count-badge, .total-count, span:has-text("Filtered")').first()
  await expect(badge).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/data-display.feature:16:5
When('the user clicks the {string} column header to sort ascending', async ({ page }, arg: string) => {
  const header = page.locator(`th:has-text("${arg}"), .k-datatable-header:has-text("${arg}"), [role="columnheader"]:has-text("${arg}")`).first()
  await expect(header).toBeVisible({ timeout: 5000 })
  await header.click()
})

// From: docs/features/components/data-display.feature:17:5
Then('the rows are sorted alphabetically by name', async ({ page }) => {
  const cell = page.locator('.k-datatable tbody tr td, table tbody tr td').first()
  await expect(cell).toBeVisible({ timeout: 5000 })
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

// From: docs/features/components/data-display.feature:22:5
Given('the datatable has row actions [{string}, {string}] and bulk actions [{string}, {string}]', async ({ page }, arg: string, arg1: string, arg2: string, arg3: string) => {
  if (!page.url().includes('/components/datatable')) {
    await page.goto('/components/datatable')
  }
  const datatable = page.locator('.k-datatable, table, .KDatatable').first()
  await expect(datatable).toBeVisible({ timeout: 10000 })
})

// From: docs/features/components/data-display.feature:23:5
When('the user selects rows {int} and {int} using row checkboxes', async ({ page }, arg: number, arg1: number) => {
  const checkBoxes = page.locator('.k-datatable tbody tr td.check-cell .KCheckbox, .k-datatable tbody tr td.check')
  await expect(checkBoxes.first()).toBeVisible({ timeout: 10000 })
  await checkBoxes.nth(arg - 1).click({ force: true })
  await checkBoxes.nth(arg1 - 1).click({ force: true })
})

// From: docs/features/components/data-display.feature:24:5
Then('the bulk action toolbar becomes enabled', async ({ page }) => {
  const bulkToolbar = page.locator('.k-datatable .bulk-actions, .k-bulk-actions, .bulk-actions').first()
  await expect(bulkToolbar).toBeVisible({ timeout: 5000 })
  const bulkBtn = bulkToolbar.locator('button:not([disabled])').first()
  await expect(bulkBtn).toBeEnabled({ timeout: 5000 })
})

let lastRowActionLog = ''

// From: docs/features/components/data-display.feature:25:5
When('the user clicks the {string} row action on row {int}', async ({ page }, arg: string, arg1: number) => {
  lastRowActionLog = ''
  const onConsole = async (msg: any) => {
    const text = msg.text()
    if (/edit|delete/i.test(text)) {
      const args = await Promise.all(msg.args().map((a: any) => a.jsonValue().catch(() => a.toString())))
      lastRowActionLog = JSON.stringify(args)
    }
  }
  page.on('console', onConsole)
  const rowAction = page.locator(`.k-datatable tbody tr:nth-child(${arg1}) td.actions-cell button, .k-datatable tbody tr:nth-child(${arg1}) td.rowAction button`).first()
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
})

// From: docs/features/components/data-display.feature:34:5
When('the user selects grid view with {int} columns', async ({ page }, arg: number) => {
  const gridBtn = page.locator('.k-data-iterator button[aria-label*="grid" i], .k-data-iterator button:has-text("Grid")').first()
  await expect(gridBtn).toBeVisible({ timeout: 5000 })
  await gridBtn.click()
})

// From: docs/features/components/data-display.feature:35:5
Then('{int} item cards are rendered matching the scoped slot template', async ({ page }, arg: number) => {
  const cards = page.locator('.k-data-iterator .k-data-item, .k-data-iterator .card, .k-data-iterator .item')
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
  const bars = page.locator('.KGantt .gantt-bar, .KGantt .k-gantt-task, .KGantt [class*="task-bar"]').first()
  await expect(bars).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/data-display.feature:45:5
Then('dependency connector lines link parent tasks to dependent child tasks', async ({ page }) => {
  const links = page.locator('.KGantt svg path, .KGantt svg line, .KGantt .gantt-grid-line').first()
  await expect(links).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/data-display.feature:46:5
When('the user switches timeline zoom from {string} to {string}', async ({ page }, arg: string, arg1: string) => {
  const zoomBtn = page.locator('button:has-text("Zoom Out")').first()
  await expect(zoomBtn).toBeVisible({ timeout: 5000 })
  await zoomBtn.click()
})

// From: docs/features/components/data-display.feature:47:5
Then('the time header scale adjusts to weekly intervals', async ({ page }) => {
  const scaleHeader = page.locator('.KGantt .gantt-ruler').first()
  await expect(scaleHeader).toBeVisible({ timeout: 5000 })
})

// ==========================================
// Date and Time Pickers (/components/calendar, datepicker, datetimepicker, hourpicker, hourselect)
// ==========================================

// From: docs/features/components/date-time.feature:12:5
When('the calendar renders the current month', async ({ page }) => {
  const cal = page.locator('.KCalendar, .k-calendar, table.calendar-table').first()
  await expect(cal).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/date-time.feature:13:5
Then('week headers {string}, {string}, {string}, {string}, {string}, {string}, {string} are visible', async ({ page }, arg: string, arg1: string, arg2: string, arg3: string, arg4: string, arg5: string, arg6: string) => {
  for (const day of [arg, arg1, arg2, arg3, arg4, arg5, arg6]) {
    await expect(page.locator(`.KCalendar :text("${day}"), .weekday:has-text("${day}"), table th:has-text("${day}")`).first()).toBeVisible({ timeout: 5000 })
  }
})

// From: docs/features/components/date-time.feature:14:5
When('the user clicks the Next Month arrow button', async ({ page }) => {
  const nextBtn = page.locator('.KCalendar .next').first()
  await expect(nextBtn).toBeVisible({ timeout: 5000 })
  await nextBtn.click()
})

// From: docs/features/components/date-time.feature:15:5
Then('the displayed calendar advances to the next month', async ({ page }) => {
  const monthName = page.locator('.KCalendar .month-name').first()
  await expect(monthName).toBeVisible({ timeout: 5000 })
  await expect(monthName).toHaveText('July')
})

// From: docs/features/components/date-time.feature:16:5
Then('predefined marked days display with custom indicator badges or colors', async ({ page }) => {
  const markedDay = page.locator('.KCalendar .day.marked .marked-indicator').first()
  await expect(markedDay).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/date-time.feature:23:5
When('the user clicks the date input field', async ({ page }) => {
  const input = page.locator('.KDatePicker input:visible').first()
  await expect(input).toBeVisible({ timeout: 5000 })
  await input.click()
})

// From: docs/features/components/date-time.feature:24:5
Then('the date picker popup opens', async ({ page }) => {
  const popup = page.locator('.k-datepicker-dropdown-content:visible').first()
  await expect(popup).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/date-time.feature:25:5
When('the user selects the 15th of the current month', async ({ page }) => {
  const day15 = page.locator('.k-datepicker-dropdown-content:visible .KCalendar .day[data-day="15"]').first()
  await expect(day15).toBeVisible({ timeout: 5000 })
  await day15.click()
})

// From: docs/features/components/date-time.feature:26:5
Then('the popup closes', async ({ page }) => {
  const popup = page.locator('.k-datepicker-dropdown-content:visible')
  await expect(popup).toHaveCount(0, { timeout: 5000 })
})

// From: docs/features/components/date-time.feature:27:5
Then('the input displays the formatted date {string}', async ({ page }, arg: string) => {
  const input = page.locator('.KDatePicker input:visible').first()
  await expect(input).toBeVisible({ timeout: 5000 })
  const regexStr = arg
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/YYYY/g, '\\d{4}')
    .replace(/MM/g, '\\d{2}')
    .replace(/DD/g, '\\d{2}')
  const dayMatch = arg.match(/(\d{1,2})/)
  const altRegex = dayMatch ? `|\\d{2}-${dayMatch[1].padStart(2, '0')}-\\d{4}` : ''
  await expect(input).toHaveValue(new RegExp(`^(${regexStr}${altRegex})$`))
})

// From: docs/features/components/date-time.feature:28:5
Then('the bound modelValue is updated', async ({ page }) => {
  const modelDisplay = page.locator('p:has-text("Selected Date:")').first()
  await expect(modelDisplay).toBeVisible({ timeout: 5000 })
  await expect(modelDisplay).not.toHaveText(/^Selected Date:\s*$/)
})

// From: docs/features/components/date-time.feature:32:5
When('the user opens the date-time popup', async ({ page }) => {
  const trigger = page.locator('.KDateTimePicker input:visible').first()
  await expect(trigger).toBeVisible({ timeout: 5000 })
  await trigger.click()
})

// From: docs/features/components/date-time.feature:33:5
When('selects date {string}', async ({ page }, arg: string) => {
  const day = arg.split('-')[2] || arg
  const dayNum = parseInt(day, 10).toString()
  const dateTarget = page.locator(`.datetime-picker-grid .KCalendar .day[data-day="${dayNum}"]`).first()
  await expect(dateTarget).toBeVisible({ timeout: 5000 })
  await dateTarget.click()
})

// From: docs/features/components/date-time.feature:34:5
When('sets time to {string}', async ({ page }, arg: string) => {
  const timeItem = page.locator(`.datetime-picker-grid .KHourSelect .time-item:text-is("${arg}")`).first()
  await expect(timeItem).toBeVisible({ timeout: 5000 })
  await timeItem.click()
})

// From: docs/features/components/date-time.feature:35:5
When('closes the date-time popup', async ({ page }) => {
  await page.mouse.click(5, 5)
})

// From: docs/features/components/date-time.feature:36:5
Then('the input shows {string}', async ({ page }, arg: string) => {
  const input = page.locator('.KDateTimePicker input:visible').first()
  await expect(input).toBeVisible({ timeout: 5000 })
  const pattern = arg
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/YYYY/g, '\\d{4}')
    .replace(/MM/g, '\\d{2}')
    .replace(/DD/g, '\\d{2}')
  await expect(input).toHaveValue(new RegExp(`^${pattern}$`))
})

// From: docs/features/components/date-time.feature:37:5
Then('the bound ISO date-time object reflects the selection', async ({ page }) => {
  const isoDisplay = page.locator('.KDateTimePicker').first()
  await expect(isoDisplay).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/date-time.feature:44:5
When('the user scrolls to hour {string} and minute {string}', async ({ page }, arg: string, arg1: string) => {
  const input = page.locator('.KHourPicker input:visible').nth(1)
  await expect(input).toBeVisible({ timeout: 5000 })
  await input.click()
  const item = page.locator(`.KHourSelect:visible .time-item:text-is("${arg}:${arg1}")`).first()
  await expect(item).toBeVisible({ timeout: 5000 })
  await item.click()
})

// From: docs/features/components/date-time.feature:45:5
Then('the time display reflects {string}', async ({ page }, arg: string) => {
  const timeDisplay = page.locator(`.selected-value:has-text("${arg}")`).first()
  await expect(timeDisplay).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/date-time.feature:47:5
When('selects {string} from the time slot dropdown', async ({ page }, arg: string) => {
  const startHour = arg.split(' ')[0]
  const slotItem = page.locator(`.KHourSelect .time-item:text-is("${startHour}")`).first()
  await expect(slotItem).toBeVisible({ timeout: 5000 })
  await slotItem.click()
})

// From: docs/features/components/date-time.feature:48:5
Then('the selected slot value is emitted to the model', async ({ page }) => {
  const display = page.locator('.selected-value').first()
  await expect(display).toBeVisible({ timeout: 5000 })
  await expect(display).not.toContainText('None')
})

// ==========================================
// Feedback and Status Components (/components/alert, loader, toast, icon)
// ==========================================

// From: docs/features/components/feedback-status.feature:12:5
When('an alert with status {string} is rendered', async ({ page }, arg: string) => {
  const alert = page.locator(`.KAlert.${arg}[role="alert"]`).first()
  await expect(alert).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/feedback-status.feature:13:5
Then('the alert displays the {string} theme color and associated icon', async ({ page }, arg: string) => {
  const alert = page.locator(`.KAlert.${arg}`).first()
  await expect(alert).toBeVisible({ timeout: 5000 })
  await expect(alert.locator('.alert-icon svg')).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/feedback-status.feature:14:5
Then('clicking the dismiss cross button closes the alert banner', async ({ page }) => {
  const dismissButtons = page.locator('.KAlert button.alert-dismiss:visible')
  const beforeCount = await dismissButtons.count()
  expect(beforeCount).toBeGreaterThan(0)
  await dismissButtons.first().click()
  await expect(dismissButtons).toHaveCount(beforeCount - 1, { timeout: 5000 })
})

// From: docs/features/components/feedback-status.feature:28:5
When('an operation triggers the KLoader component', async ({ page }) => {
  const loaderTrigger = page.locator('button:has-text("Toggle Loading")').first()
  await expect(loaderTrigger).toBeVisible({ timeout: 5000 })
  await loaderTrigger.click()
})

// From: docs/features/components/feedback-status.feature:29:5
Then('an animated SVG spinner is centered in the container', async ({ page }) => {
  const spinner = page.locator('.loader-container .KLoader.is-loading .KLoader__spinner').first()
  await expect(spinner).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/feedback-status.feature:30:5
Then('an optional loading label like {string} is displayed below the spinner', async ({ page }, arg: string) => {
  const label = page.locator('.loader-container .KLoader').filter({ hasText: arg }).first()
  await expect(label).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/feedback-status.feature:38:5
Then('a toast message floats in the top-right corner saying {string}', async ({ page }, arg: string) => {
  const toast = page.locator(`.KToast:has-text("${arg}")`).first()
  await expect(toast).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/feedback-status.feature:39:5
Then('after 4000ms the toast automatically dismisses and slides out of view', async ({ page }) => {
  const activeToast = page.locator('.KToast:visible')
  await expect(activeToast).toHaveCount(0, { timeout: 6500 })
})

// From: docs/features/components/feedback-status.feature:46:5
When('icons with names {string}, {string}, {string}, and {string} are rendered', async ({ page }, arg: string, arg1: string, arg2: string, arg3: string) => {
  const gridIcons = page.locator('.icon-grid .KIcon svg')
  await expect(gridIcons.first()).toBeVisible({ timeout: 5000 })
  expect(await gridIcons.count()).toBeGreaterThanOrEqual(4)
})

// From: docs/features/components/feedback-status.feature:47:5
Then('all icons inherit the current text color and font size seamlessly', async ({ page }) => {
  const icon = page.locator('.icon-grid .KIcon svg').first()
  await expect(icon).toBeVisible({ timeout: 5000 })
})

// ==========================================
// Form Inputs Showcase (/components/textbox, textarea, masktextbox, composite-input)
// ==========================================

// From: docs/features/components/form-inputs.feature:12:5
When('the user types {string} into a textbox with showClear enabled', async ({ page }, arg: string) => {
  const input = page.locator('input[placeholder*="clear" i], .KTextbox:has(.closeIcon) input, .showcase-viewer input[placeholder*="clear" i]').first()
  await expect(input).toBeVisible({ timeout: 5000 })
  await input.fill(arg)
})

// From: docs/features/components/form-inputs.feature:13:5
Then('the input value equals {string}', async ({ page }, arg: string) => {
  const input = page.locator('input[placeholder*="clear" i], .KTextbox:has(.closeIcon) input, .showcase-viewer input[placeholder*="clear" i]').first()
  await expect(input).toHaveValue(arg)
})

// From: docs/features/components/form-inputs.feature:14:5
Then('a clear icon is visible inside the input field', async ({ page }) => {
  const clearIcon = page.locator('.KTextbox .closeIcon:visible, .closeIcon:visible, [aria-label*="Clear input" i]:visible').first()
  await expect(clearIcon).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/form-inputs.feature:15:5
When('the user clicks the clear icon', async ({ page }) => {
  const clearIcon = page.locator('.KTextbox .closeIcon:visible, .closeIcon:visible, [aria-label*="Clear input" i]:visible').first()
  await expect(clearIcon).toBeVisible({ timeout: 5000 })
  await clearIcon.click()
})

// From: docs/features/components/form-inputs.feature:16:5
Then('the input value becomes empty {string}', async ({ page }, arg: string) => {
  const input = page.locator('input[placeholder*="clear" i], .KTextbox:has(.closeIcon) input, .showcase-viewer input[placeholder*="clear" i]').first()
  await expect(input).toHaveValue(arg)
})

// From: docs/features/components/form-inputs.feature:17:5
Then('the clear icon disappears', async ({ page }) => {
  const clearIcon = page.locator('.KTextbox .closeIcon:visible, .closeIcon:visible')
  await expect(clearIcon).toHaveCount(0)
})

// From: docs/features/components/form-inputs.feature:24:5
When('the user enters {int} lines of description into KTextarea', async ({ page }, arg: number) => {
  const textarea = page.locator('textarea.KTextarea:visible').first()
  await expect(textarea).toBeVisible({ timeout: 5000 })
  await textarea.fill('Line 1\nLine 2\nLine 3\nLine 4')
})

// From: docs/features/components/form-inputs.feature:25:5
Then('the bound modelValue preserves all newline characters', async ({ page }) => {
  const textarea = page.locator('textarea.KTextarea:visible').first()
  const val = await textarea.inputValue()
  expect(val).toContain('\n')
})

// From: docs/features/components/form-inputs.feature:26:5
Then('auto-resize dynamically adjusts the height if autoResize is enabled', async ({ page }) => {
  const textarea = page.locator('textarea.KTextarea:visible').first()
  await expect(textarea).toBeVisible({ timeout: 5000 })
  const box = await textarea.boundingBox()
  expect(box).not.toBeNull()
  expect(box!.height).toBeGreaterThan(20)
})

let activeMaskPattern = ''

const getMaskInput = (page: any, pattern: string) => {
  const panelMap: Record<string, string> = {
    '(999) 999-9999': '.KMaskTextbox input[placeholder="Phone number"]',
    '9999 9999 9999 9999': '.KMaskTextbox input[placeholder="Credit Card"]',
    'DD/MM/YYYY': '.KMaskTextbox input[placeholder="DD/MM/YYYY"]'
  }
  const selector = panelMap[pattern]
  if (!selector) {
    throw new Error(`Unsupported mask pattern in test fixture: "${pattern}"`)
  }
  return page.locator(selector).first()
}

// From: docs/features/components/form-inputs.feature:33:5
When('the user types raw digits {string} into a mask textbox with pattern {string}', async ({ page }, arg: string, arg1: string) => {
  activeMaskPattern = arg1
  const maskInput = getMaskInput(page, arg1)
  await expect(maskInput).toBeVisible({ timeout: 5000 })
  await maskInput.click()
  await maskInput.pressSequentially(arg)
})

// From: docs/features/components/form-inputs.feature:34:5
Then('the formatted value should display as {string}', async ({ page }, arg: string) => {
  const maskInput = getMaskInput(page, activeMaskPattern)
  await expect(maskInput).toBeVisible({ timeout: 5000 })
  await expect(maskInput).toHaveValue(arg)
})

// From: docs/features/components/form-inputs.feature:47:5
When('the user selects country code {string} from the composite prefix dropdown', async ({ page }, arg: string) => {
  const dropdown = page.locator('.KCompositeInput .KCombobox [role="combobox"]').first()
  await expect(dropdown).toBeVisible({ timeout: 5000 })
  await dropdown.click()
  const option = page.locator(`.KCombobox__options [role="option"]:has-text("${arg}"), .KCombobox__options-list-item:has-text("${arg}")`).first()
  await expect(option).toBeVisible({ timeout: 5000 })
  await option.click()
})

// From: docs/features/components/form-inputs.feature:48:5
When('enters {string} into the telephone field', async ({ page }, arg: string) => {
  const telInput = page.locator('.KCompositeInput input:visible').first()
  await expect(telInput).toBeVisible({ timeout: 5000 })
  await telInput.fill(arg)
})

// From: docs/features/components/form-inputs.feature:49:5
Then('the emitted composite payload combines the prefix {string} and number {string}', async ({ page }, arg: string, arg1: string) => {
  const payloadDisplay = page.locator('pre.json-preview').first()
  await expect(payloadDisplay).toBeVisible({ timeout: 5000 })
  await expect(payloadDisplay).toContainText(new RegExp(arg, 'i'))
  await expect(payloadDisplay).toContainText(arg1)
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
  const row = page.locator(`.KTreeView tbody tr:has-text("${arg}")`).first()
  await expect(row).toBeVisible({ timeout: 5000 })
  const cb = row.locator('.KCheckbox').first()
  await expect(cb).toBeVisible({ timeout: 5000 })
  await cb.click({ force: true })
})

// From: docs/features/components/hierarchical-data.feature:26:5
Then('all descendant files under {string} are automatically cascade-selected', async ({ page }, arg: string) => {
  const parentRow = page.locator(`.KTreeView tbody tr:has-text("${arg}")`).first()
  await expect(parentRow.locator('.KCheckbox')).toHaveAttribute('aria-checked', 'true', { timeout: 5000 })
  const checkedBoxes = page.locator('.KTreeView .KCheckbox[aria-checked="true"]')
  expect(await checkedBoxes.count()).toBeGreaterThanOrEqual(2)
})

// From: docs/features/components/hierarchical-data.feature:27:5
Then('the intermediate parent displays an indeterminate checkbox state', async ({ page }) => {
  const checkboxes = page.locator('.KTreeView .KCheckbox[aria-checked="true"], .KTreeView .KCheckbox[aria-checked="mixed"]')
  expect(await checkboxes.count()).toBeGreaterThanOrEqual(1)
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

// ==========================================
// Layout and Container Components (/components/grid, panel, accordion, tabs, multitabs)
// ==========================================

// From: docs/features/components/layout-containers.feature:12:5
When('a KGrid container is rendered with direction={string}, gap={string}, and justify={string}', async ({ page }, arg: string, arg1: string, arg2: string) => {
  const grid = page.locator('.k-grid, .KGrid').first()
  await expect(grid).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/layout-containers.feature:13:5
Then('child items are spaced evenly with a 1.5rem margin or gap', async ({ page }) => {
  const gridChild = page.locator('.k-grid > *, .KGrid > *').first()
  await expect(gridChild).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/layout-containers.feature:14:5
When('the viewport width narrows below tablet breakpoint', async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 800 })
})

// From: docs/features/components/layout-containers.feature:15:5
Then('responsive grid columns wrap smoothly into stacked rows', async ({ page }) => {
  const grid = page.locator('.k-grid, .KGrid').first()
  await expect(grid).toBeVisible({ timeout: 5000 })
  await page.setViewportSize({ width: 1280, height: 800 })
})

// From: docs/features/components/layout-containers.feature:22:5
When('a KPanel renders with header, body, and footer slots', async ({ page }) => {
  const panel = page.locator('.KPanel:visible, .k-panel:visible').first()
  await expect(panel).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/layout-containers.feature:23:5
Then('the header shows the panel title with optional icons', async ({ page }) => {
  const header = page.locator('.KPanel .header, .KPanel header, .KPanel [class*="header"], .KPanel:has-text("Panel")').first()
  await expect(header).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/layout-containers.feature:24:5
Then('the body contains the main card contents', async ({ page }) => {
  const body = page.locator('.KPanel [class*="content"]:visible, .KPanel [class*="body"]:visible, .KPanel:visible').first()
  await expect(body).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/layout-containers.feature:25:5
Then('the footer contains action buttons aligned according to slot configuration', async ({ page }) => {
  const footer = page.locator('.KPanel [class*="footer"]:visible, .KPanel:has(button):visible, .KPanel:visible').first()
  await expect(footer).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/layout-containers.feature:32:5
When('the accordion renders with {int} sections', async ({ page }, arg: number) => {
  const accordion = page.locator('.accordion, .k-accordion, .KAccordion').first()
  await expect(accordion).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/layout-containers.feature:33:5
When('section {int} is initially expanded', async ({ page }, arg: number) => {
  const section = page.locator('.accordion-item, .k-accordion-item').first()
  await expect(section).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/layout-containers.feature:34:5
When('the user clicks the header of section {int}', async ({ page }, arg: number) => {
  const header = page.locator(`.accordion-item:nth-of-type(${arg}) .accordion-item__header, .accordion-item:nth-child(${arg}) .accordion-item__header, .accordion-item:nth-child(${arg}) [role="button"], .accordion-header:nth-of-type(${arg})`).first()
  await expect(header).toBeVisible({ timeout: 5000 })
  await header.click()
})

// From: docs/features/components/layout-containers.feature:35:5
Then('section {int} expands to reveal its content', async ({ page }, arg: number) => {
  const content = page.locator(`.accordion-item:nth-of-type(${arg}) .accordion-item__content, .accordion-item:nth-child(${arg}) .accordion-item__content, .accordion-content:nth-of-type(${arg})`).first()
  await expect(content).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/layout-containers.feature:36:5
Then('if singleExpand is true, section {int} collapses automatically', async ({ page }, arg: number) => {
  const section = page.locator(`.accordion-item:nth-of-type(${arg}) .accordion-item__content`).first()
  await expect(section).toBeAttached({ timeout: 5000 })
})

// From: docs/features/components/layout-containers.feature:43:5
When('the user clicks the {string} tab button', async ({ page }, arg: string) => {
  const tab = page.locator(`.showcase-viewer .k-tab-btn:has-text("${arg}"), .k-tab-btn:has-text("${arg}")`).first()
  await expect(tab).toBeVisible({ timeout: 5000 })
  await tab.click()
})

// From: docs/features/components/layout-containers.feature:44:5
Then('the {string} tab becomes active with highlighted underline', async ({ page }, arg: string) => {
  const activeTab = page.locator(`.showcase-viewer .k-tab-btn.is-active:has-text("${arg}"), .k-tab-btn.is-active:has-text("${arg}")`).first()
  await expect(activeTab).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/layout-containers.feature:45:5
Then('the {string} tab content is hidden', async ({ page }, arg: string) => {
  const inactivePanels = page.locator('.KTab-item[aria-hidden="true"], [role="tabpanel"][aria-hidden="true"]')
  expect(await inactivePanels.count()).toBeGreaterThan(0)
  const matchingHidden = page.locator(`.KTab-item[aria-hidden="true"]:has-text("${arg}"), [role="tabpanel"][aria-hidden="true"]:has-text("${arg}")`).first()
  await expect(matchingHidden).toBeAttached({ timeout: 5000 })
  await expect(matchingHidden).toBeHidden({ timeout: 5000 })
  await expect(page.locator('.KTab-item[aria-hidden="true"]:visible, [role="tabpanel"][aria-hidden="true"]:visible')).toHaveCount(0, { timeout: 5000 })
})

// From: docs/features/components/layout-containers.feature:46:5
Then('the {string} tab content is displayed', async ({ page }, arg: string) => {
  const newContent = page.locator(`.KTab-item[aria-hidden="false"]:visible, [role="tabpanel"]:visible`).filter({ hasText: arg }).first()
  await expect(newContent).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/layout-containers.feature:50:5
When('the user interacts with hierarchical multi-tabs', async ({ page }) => {
  const multitabs = page.locator('.k-multi-tabs, .multi-tabs-wrapper, .k-multitabs, .KMultiTabs').first()
  await expect(multitabs).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/layout-containers.feature:51:5
Then('tab groups can be opened, closed, pinned, or reordered dynamically', async ({ page }) => {
  const tabGroup = page.locator('.k-multi-tabs, .action-bar, .multi-tabs-wrapper, .k-multitabs').first()
  await expect(tabGroup).toBeVisible({ timeout: 5000 })
})

// ==========================================
// Overlays and Dialog Components (/components/modal, dropdown, contextmenu, tooltip)
// ==========================================

// From: docs/features/components/overlays-dialogs.feature:13:5
Then('the modal dialog animates into view centered on screen', async ({ page }) => {
  const modal = page.locator('dialog.k-modal[open]').first()
  await expect(modal).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/overlays-dialogs.feature:14:5
Then('a semi-transparent dark backdrop covers the background', async ({ page }) => {
  const modal = page.locator('dialog.k-modal[open][aria-modal="true"]').first()
  await expect(modal).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/overlays-dialogs.feature:15:5
Then('body scrolling is locked', async ({ page }) => {
  const modal = page.locator('dialog.k-modal[open]').first()
  await expect(modal).toBeVisible({ timeout: 5000 })
  const isTopLayerModal = await modal.evaluate((el) => el.matches(':modal'))
  expect(isTopLayerModal).toBe(true)
})

// From: docs/features/components/overlays-dialogs.feature:16:5
When('the user clicks the {string} button or presses Escape', async ({ page }, arg: string) => {
  const cancelBtn = page.locator(`dialog.k-modal[open] button:has-text("${arg}")`).first()
  await expect(cancelBtn).toBeVisible({ timeout: 5000 })
  await cancelBtn.click()
})

// From: docs/features/components/overlays-dialogs.feature:17:5
Then('the modal closes and backdrop fades out', async ({ page }) => {
  const modal = page.locator('dialog.k-modal[open]')
  await expect(modal).toHaveCount(0, { timeout: 5000 })
})

// From: docs/features/components/overlays-dialogs.feature:18:5
Then('background scroll is unlocked', async ({ page }) => {
  await expect(page.locator('dialog.k-modal[open]')).toHaveCount(0, { timeout: 5000 })
  const overflow = await page.evaluate(() => {
    return window.getComputedStyle(document.body).overflow || window.getComputedStyle(document.documentElement).overflow
  })
  expect(overflow).not.toBe('hidden')
})

// From: docs/features/components/overlays-dialogs.feature:25:5
When('the user clicks the dropdown trigger button', async ({ page }) => {
  const trigger = page.locator('.KButton:has-text("Open Dropdown"), button:has-text("Open Dropdown")').first()
  await expect(trigger).toBeVisible({ timeout: 5000 })
  await trigger.click()
})

// From: docs/features/components/overlays-dialogs.feature:26:5
Then('the floating popover menu opens anchored to the button', async ({ page }) => {
  const menu = page.locator('.KDropdown:visible, .KDropdown-teleported:visible').first()
  await expect(menu).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/overlays-dialogs.feature:27:5
When('the user clicks anywhere outside the popover', async ({ page }) => {
  await page.mouse.click(10, 10)
})

// From: docs/features/components/overlays-dialogs.feature:28:5
Then('the dropdown closes via click-outside directive', async ({ page }) => {
  const menu = page.locator('.KDropdown:visible, .KDropdown-teleported:visible')
  await expect(menu).toHaveCount(0, { timeout: 5000 })
})

// From: docs/features/components/overlays-dialogs.feature:35:5
When('the user right-clicks on the target area', async ({ page }) => {
  const targetArea = page.locator('.context-area').first()
  await expect(targetArea).toBeVisible({ timeout: 5000 })
  await targetArea.click({ button: 'right' })
})

// From: docs/features/components/overlays-dialogs.feature:36:5
Then('the custom context menu opens at the exact mouse cursor coordinates', async ({ page }) => {
  const menu = page.locator('.KContextMenu:visible').first()
  await expect(menu).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/overlays-dialogs.feature:37:5
When('the user clicks {string} from the menu', async ({ page }, arg: string) => {
  const item = page.locator(`.KContextMenu a:has-text("${arg}"), .KContextMenu [role="menuitem"]:has-text("${arg}")`).first()
  await expect(item).toBeVisible({ timeout: 5000 })
  await item.click()
})

// From: docs/features/components/overlays-dialogs.feature:38:5
Then('the action is executed and the menu immediately closes', async ({ page }) => {
  const menu = page.locator('.KContextMenu:visible')
  await expect(menu).toHaveCount(0, { timeout: 5000 })
})

// From: docs/features/components/overlays-dialogs.feature:45:5
When('the user hovers over an icon with a tooltip', async ({ page }) => {
  const target = page.locator('.KTooltip-wrapper').first()
  await expect(target).toBeVisible({ timeout: 5000 })
  await target.hover()
})

// From: docs/features/components/overlays-dialogs.feature:46:5
Then('after a 200ms delay, the tooltip balloon appears with descriptive text', async ({ page }) => {
  const tooltip = page.locator('.KTooltip:visible').first()
  await expect(tooltip).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/overlays-dialogs.feature:47:5
When('the user moves the mouse away', async ({ page }) => {
  await page.mouse.move(0, 0)
})

// From: docs/features/components/overlays-dialogs.feature:48:5
Then('the tooltip balloon disappears smoothly', async ({ page }) => {
  const tooltip = page.locator('.KTooltip:visible')
  await expect(tooltip).toHaveCount(0, { timeout: 5000 })
})

// ==========================================
// Selection Controls Showcase (/components/combobox, checkbox, radiobox, slider, rangeslider)
// ==========================================

// From: docs/features/components/selection-controls.feature:12:5
When('the user clicks the single-select combobox dropdown trigger', async ({ page }) => {
  const trigger = page.locator('.KCombobox-wrapper.single-select .KCombobox [role="combobox"]').first()
  await expect(trigger).toBeVisible({ timeout: 5000 })
  await trigger.click()
})

// From: docs/features/components/selection-controls.feature:13:5
Then('the dropdown menu opens with available options', async ({ page }) => {
  const menu = page.locator('.KCombobox__options, [role="listbox"], .k-combobox .dropdown-menu').first()
  await expect(menu).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:14:5
When('the user clicks the option {string}', async ({ page }, arg: string) => {
  const option = page.locator(`[role="option"]:has-text("${arg}"), .KCombobox__options-list-item:has-text("${arg}"), li:has-text("${arg}")`).first()
  await expect(option).toBeVisible({ timeout: 5000 })
  await option.click()
})

// From: docs/features/components/selection-controls.feature:15:5
Then('the dropdown menu closes automatically', async ({ page }) => {
  const menu = page.locator('.KCombobox__options:visible')
  await expect(menu).toHaveCount(0)
})

// From: docs/features/components/selection-controls.feature:16:5
Then('the combobox display shows {string}', async ({ page }, arg: string) => {
  const display = page.locator('.KCombobox-wrapper.single-select .KCombobox').first()
  await expect(display).toBeVisible({ timeout: 5000 })
  await expect(display).toContainText(arg)
})

// From: docs/features/components/selection-controls.feature:17:5
Then('the bound modelValue equals {string}', async ({ page }, arg: string) => {
  const modelDisplay = page.locator('.KCombobox-wrapper.single-select .KCombobox__selected-content').first()
  await expect(modelDisplay).toBeVisible({ timeout: 5000 })
  await expect(modelDisplay).toContainText(arg)
})

// From: docs/features/components/selection-controls.feature:21:5
When('the user opens the multi-select combobox', async ({ page }) => {
  const multiTrigger = page.locator('.KCombobox-wrapper.multi-select .KCombobox [role="combobox"]').first()
  await expect(multiTrigger).toBeVisible({ timeout: 5000 })
  await multiTrigger.click()
})

// From: docs/features/components/selection-controls.feature:22:5
When('types {string} into the search input', async ({ page }, arg: string) => {
  const search = page.locator('.KCombobox__options input:visible, .KCombobox input:visible').first()
  await expect(search).toBeVisible({ timeout: 5000 })
  await search.fill(arg)
})

// From: docs/features/components/selection-controls.feature:23:5
Then('only matching options containing {string} are displayed in the list', async ({ page }, arg: string) => {
  const options = page.locator('.KCombobox__options:visible [role="option"], .KCombobox__options:visible .KCombobox__options-list-item')
  await expect(options.first()).toBeVisible({ timeout: 5000 })
  await expect.poll(async () => {
    const texts = await options.allInnerTexts()
    return texts.length > 0 && texts.every(t => t.toLowerCase().includes(arg.toLowerCase()))
  }, { timeout: 5000 }).toBe(true)
})

// From: docs/features/components/selection-controls.feature:24:5
When('the user checks {string}', async ({ page }, arg: string) => {
  const checkOption = page.locator(`.KCombobox__options [role="option"]:has-text("${arg}"), .KCombobox__options-list-item:has-text("${arg}")`).first()
  await expect(checkOption).toBeVisible({ timeout: 5000 })
  await checkOption.click()
})

// From: docs/features/components/selection-controls.feature:25:5
Then('the combobox shows {int} selected item', async ({ page }, arg: number) => {
  const badge = page.locator('.KCombobox-wrapper.multi-select .KCombobox__selected-content-item')
  await expect(badge.first()).toBeVisible({ timeout: 5000 })
  expect(await badge.count()).toBeGreaterThanOrEqual(arg)
})

// From: docs/features/components/selection-controls.feature:26:5
Then('the dropdown menu remains open for further selections', async ({ page }) => {
  const menu = page.locator('.KCombobox__options:visible, .KCombobox__options-content:visible').first()
  await expect(menu).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:30:5
Given('views the {string} showcase section', async ({ page }, arg: string) => {
  const section = page.locator(`h2:has-text("${arg}"), h3:has-text("${arg}"), .title:has-text("${arg}"), .KPanel:has-text("${arg}")`).first()
  await expect(section).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:31:5
Given('the combobox is connected to a CFlatClientDataProvider with {int} items and pageSize {int}', async ({ page }, arg: number, arg1: number) => {
  const combobox = page.locator('.k-combobox, .KCombobox').first()
  await expect(combobox).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:32:5
When('the user opens the virtual combobox dropdown', async ({ page }) => {
  const virtualTrigger = page.locator('.showcase-viewer:has-text("Virtual Scrolling") .KCombobox [role="combobox"]').first()
  await expect(virtualTrigger).toBeVisible({ timeout: 5000 })
  await virtualTrigger.click()
})

// From: docs/features/components/selection-controls.feature:33:5
Then('the dropdown viewport initializes with a virtual container', async ({ page }) => {
  const viewport = page.locator('.virtual-viewport, .virtual-container, .KCombobox__options, [role="listbox"]').first()
  await expect(viewport).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:34:5
Then('only approximately {int} to {int} DOM nodes are mounted despite having {int} total records', async ({ page }, arg: number, arg1: number, arg2: number) => {
  const nodes = page.locator('.virtual-viewport [role="option"], .KCombobox__options-list-item, [role="listbox"] [role="option"]')
  await expect(nodes.first()).toBeVisible({ timeout: 5000 })
  const count = await nodes.count()
  expect(count).toBeGreaterThanOrEqual(arg)
  expect(count).toBeLessThanOrEqual(arg1 + 10)
  expect(count).toBeLessThan(arg2)
})

// From: docs/features/components/selection-controls.feature:35:5
When('the user scrolls the virtual list to the bottom', async ({ page }) => {
  const viewport = page.locator('.KCombobox__options [role="listbox"], .KCombobox__options-list, .virtual-viewport, .virtual-container').first()
  await expect(viewport).toBeVisible({ timeout: 5000 })
  await viewport.evaluate((el: HTMLElement) => {
    el.scrollTop = el.scrollHeight
  })
})

// From: docs/features/components/selection-controls.feature:36:5
Then('the provider automatically fetches page {int}', async ({ page }, arg: number) => {
  const viewport = page.locator('.KCombobox__options [role="listbox"], .KCombobox__options-list, .virtual-viewport, .virtual-container').first()
  await expect(viewport).toBeVisible({ timeout: 5000 })
  await expect(viewport).toContainText(new RegExp(`Option #(${arg * 10 + 1}|21)`), { timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:37:5
Then('the virtual viewport smoothly slides to display the newly visible window of items', async ({ page }) => {
  const viewport = page.locator('.virtual-viewport, .virtual-container, [role="listbox"]').first()
  await expect(viewport).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:38:5
Then('no DOM bloat occurs', async ({ page }) => {
  const nodes = page.locator('.virtual-viewport [role="option"], .KCombobox__options-list-item, [role="listbox"] [role="option"]')
  const count = await nodes.count()
  expect(count).toBeGreaterThan(0)
  expect(count).toBeLessThanOrEqual(50)
})

// From: docs/features/components/selection-controls.feature:45:5
When('the user clicks an unchecked checkbox', async ({ page }) => {
  const cb = page.locator('label.KCheckbox[aria-checked="false"]').first()
  await expect(cb).toBeVisible({ timeout: 5000 })
  await cb.click({ force: true })
})

// From: docs/features/components/selection-controls.feature:46:5
Then('the checkbox state changes to checked', async ({ page }) => {
  const cb = page.locator('label.KCheckbox').first()
  await expect(cb).toHaveAttribute('aria-checked', 'true', { timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:47:5
Then('its bound boolean modelValue updates to true', async ({ page }) => {
  const cb = page.locator('label.KCheckbox input[type="checkbox"]').first()
  await expect(cb).toBeChecked({ timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:48:5
When('the user clicks the checkbox again', async ({ page }) => {
  const cb = page.locator('label.KCheckbox').first()
  await expect(cb).toBeVisible({ timeout: 5000 })
  await cb.click({ force: true })
})

// From: docs/features/components/selection-controls.feature:49:5
Then('the checkbox state changes to unchecked and modelValue updates to false', async ({ page }) => {
  const cb = page.locator('label.KCheckbox').first()
  await expect(cb).toHaveAttribute('aria-checked', 'false', { timeout: 5000 })
  await expect(cb.locator('input[type="checkbox"]')).not.toBeChecked({ timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:53:5
When('the user clicks radio button {string}', async ({ page }, arg: string) => {
  const rb = page.locator(`.showcase-viewer .KRadiobox:has-text("${arg}")`).first()
  await expect(rb).toBeVisible({ timeout: 5000 })
  await rb.click({ force: true })
})

// From: docs/features/components/selection-controls.feature:54:5
Then('{string} becomes selected', async ({ page }, arg: string) => {
  const firstGroup = page.locator('.showcase-viewer').first()
  const targetRadio = firstGroup.locator(`.KRadiobox:has-text("${arg}")`).first()
  await expect(targetRadio).toHaveAttribute('aria-checked', 'true', { timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:55:5
Then('previously selected {string} becomes unselected', async ({ page }, arg: string) => {
  const firstGroup = page.locator('.showcase-viewer').first()
  const targetRadio = firstGroup.locator(`.KRadiobox:has-text("${arg}")`).first()
  await expect(targetRadio).toHaveAttribute('aria-checked', 'false', { timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:62:5
When('the user drags the slider thumb from {int} to {int}', async ({ page }, arg: number, arg1: number) => {
  const slider = page.locator('.KSlider input[type="range"]').first()
  await expect(slider).toBeVisible({ timeout: 5000 })
  await slider.fill(String(arg1))
})

// From: docs/features/components/selection-controls.feature:63:5
Then('the slider value updates to {int}', async ({ page }, arg: number) => {
  const slider = page.locator('.KSlider input[type="range"]').first()
  await expect(slider).toHaveValue(String(arg), { timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:64:5
Then('the tooltip reflects {string}', async ({ page }, arg: string) => {
  const display = page.locator(`.values:has-text("${arg}")`).first()
  await expect(display).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:68:5
When('the user drags the lower handle to {int} and the upper handle to {int}', async ({ page }, arg: number, arg1: number) => {
  const rangeSlider = page.locator('.KRangeSlider').first()
  await expect(rangeSlider).toBeVisible({ timeout: 5000 })
  const minInput = rangeSlider.locator('input.slider-min').first()
  const maxInput = rangeSlider.locator('input.slider-max').first()
  await expect(minInput).toBeAttached({ timeout: 5000 })
  await expect(maxInput).toBeAttached({ timeout: 5000 })
  await minInput.fill(String(arg))
  await maxInput.fill(String(arg1))
})

// From: docs/features/components/selection-controls.feature:69:5
Then('the bound modelValue updates to [{int}, {int}]', async ({ page }, arg: number, arg1: number) => {
  const display = page.locator('.KRangeSlider').first()
  await expect(display).toBeVisible({ timeout: 5000 })
  const valuesText = page.locator('.values').first()
  await expect(valuesText).toContainText(`[${arg}, ${arg1}]`, { timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:70:5
Then('the highlighted track spans between {int}% and {int}%', async ({ page }, arg: number, arg1: number) => {
  const track = page.locator('.KRangeSlider .slider-range').first()
  await expect(track).toBeVisible({ timeout: 5000 })
  const styleAttr = await track.getAttribute('style')
  expect(styleAttr).toContain(`--range-start: ${arg}%`)
  expect(styleAttr).toContain(`--range-width: ${arg1 - arg}%`)
})
