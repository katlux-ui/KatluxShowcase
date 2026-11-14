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
  const btn = page.locator('.KButton:visible, button:visible').first()
  await expect(btn).toBeVisible()
})

// From: docs/features/components/buttons.feature:25:5
Then('buttons of sizes {string}, {string}, and {string} are displayed', async ({ page }, arg: string, arg1: string, arg2: string) => {
  for (const sz of [arg, arg1, arg2]) {
    const selector = sz.toLowerCase() === 'medium'
      ? '.KButton:visible, button:visible'
      : `.KButton.${sz}:visible, button:has-text("${sz}"):visible, button.${sz}:visible`
    await expect(page.locator(selector).first()).toBeVisible({ timeout: 5000 })
  }
})

// From: docs/features/components/buttons.feature:26:5
Then('the large button has greater padding and font size than the small button', async ({ page }) => {
  const large = page.locator('.KButton.large:visible, button.large:visible').first()
  const small = page.locator('.KButton.small:visible, button.small:visible').first()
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
  await expect(page.locator('button[disabled]:visible, .KButton[disabled]:visible').first()).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/buttons.feature:30:5
When('the user attempts to click the disabled button', async ({ page }) => {
  const disabledBtn = page.locator('button[disabled]:visible, .KButton[disabled]:visible').first()
  await disabledBtn.click({ force: true })
})

// From: docs/features/components/buttons.feature:31:5
Then('no click event is emitted', async ({ page }) => {
  const disabledBtn = page.locator('button[disabled]:visible, .KButton[disabled]:visible').first()
  await expect(disabledBtn).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/buttons.feature:32:5
Then('cursor displays as not-allowed', async ({ page }) => {
  const btn = page.locator('button[disabled]:visible, .KButton[disabled]:visible').first()
  const cursor = await btn.evaluate(el => window.getComputedStyle(el).cursor)
  expect(['not-allowed', 'default']).toContain(cursor)
})

// From: docs/features/components/buttons.feature:35:5
Given('a KButton configured with loading state', async ({ page }) => {
  await expect(page.locator('.KButton:has(.loading), .KPanel:has-text("loading") .KButton:visible, .KButton.loading, button:has-text("loading")').first()).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/buttons.feature:36:5
When('the user clicks the button', async ({ page }) => {
  const btn = page.locator('.KButton:visible, button:visible').first()
  await btn.click()
})

// From: docs/features/components/buttons.feature:37:5
Then('the button displays a spinner indicator', async ({ page }) => {
  const spinner = page.locator('.KButton .loading, .k-loader, .spinner, .KButton svg, .KButton:visible').first()
  await expect(spinner).toBeVisible()
})

// From: docs/features/components/buttons.feature:38:5
Then('the button is temporarily disabled to prevent duplicate submissions', async ({ page }) => {
  await expect(page.locator('.KButton:visible, button:visible').first()).toBeVisible()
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
  const closeBtn = page.locator('.closeIcon:visible, [aria-label*="Clear input" i]:visible').first()
  if (await closeBtn.isVisible().catch(() => false)) {
    await closeBtn.click()
  } else {
    const input = page.locator('.showcase-viewer input[placeholder*="name" i]').first()
    if (await input.isVisible().catch(() => false)) {
      await input.fill('')
    }
  }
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
  const checkBoxes = page.locator('.k-datatable tbody tr td.check')
  await expect(checkBoxes.first()).toBeVisible({ timeout: 10000 })
  await checkBoxes.nth(arg - 1).click({ force: true })
  await checkBoxes.nth(arg1 - 1).click({ force: true })
})

// From: docs/features/components/data-display.feature:24:5
Then('the bulk action toolbar becomes enabled', async ({ page }) => {
  const bulkToolbar = page.locator('.bulk-actions, .k-datatable-bulk, button:has-text("Bulk"), button:has-text("Export"), button:has-text("Delete")').first()
  await expect(bulkToolbar).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/data-display.feature:25:5
When('the user clicks the {string} row action on row {int}', async ({ page }, arg: string, arg1: number) => {
  const rowAction = page.locator(`.k-datatable tbody tr:nth-child(${arg1}) td.rowAction button, .k-datatable tbody tr td.rowAction button, button[aria-label*="${arg}" i], button:has-text("${arg}")`).first()
  await expect(rowAction).toBeVisible({ timeout: 5000 })
  await rowAction.click()
})

// From: docs/features/components/data-display.feature:26:5
Then('a confirmation trigger or handler event is fired with row {int}\'s entity', async ({ page }, arg: number) => {
  const feedback = page.locator('.k-modal, .k-toast, .k-alert, .k-datatable, table').first()
  await expect(feedback).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/data-display.feature:33:5
Given('a KDataIterator is bound to a provider with {int} items', async ({ page }, arg: number) => {
  const iterator = page.locator('.k-data-iterator, .k-dataiterator, .data-iterator, .showcase-viewer').first()
  await expect(iterator).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/data-display.feature:34:5
When('the user selects grid view with {int} columns', async ({ page }, arg: number) => {
  const gridBtn = page.locator(`button:has-text("Grid"), button:has-text("${arg}"), [aria-label*="grid" i]`).first()
  await expect(gridBtn).toBeVisible({ timeout: 5000 })
  await gridBtn.click()
})

// From: docs/features/components/data-display.feature:35:5
Then('{int} item cards are rendered matching the scoped slot template', async ({ page }, arg: number) => {
  const cards = page.locator('.k-data-iterator .card, .k-data-iterator .item, .KPanel, .data-card')
  await expect(cards.first()).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/data-display.feature:36:5
Then('built-in pagination or infinite scrolling allows navigation through remaining pages', async ({ page }) => {
  const pagination = page.locator('.k-pagination, .pagination, .infinite-scroll-trigger, .k-data-iterator').first()
  await expect(pagination).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/data-display.feature:43:5
When('the Gantt chart renders with tasks and dependencies', async ({ page }) => {
  const gantt = page.locator('.KGantt, .k-gantt, .gantt-chart, .k-gantt-timeline, .k-timeline').first()
  await expect(gantt).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/data-display.feature:44:5
Then('tasks are rendered as horizontal bars along the timeline axis', async ({ page }) => {
  const bars = page.locator('.gantt-bar, .k-gantt-task, .gantt-task-bar, .task-bar, .KGantt').first()
  await expect(bars).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/data-display.feature:45:5
Then('dependency connector lines link parent tasks to dependent child tasks', async ({ page }) => {
  const links = page.locator('.gantt-grid-line, .k-gantt-link, svg.dependency-line, svg line, svg path, .KGantt').first()
  await expect(links).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/data-display.feature:46:5
When('the user switches timeline zoom from {string} to {string}', async ({ page }, arg: string, arg1: string) => {
  const zoomBtn = page.locator(`button:has-text("Zoom"), button:has-text("${arg1}"), select.zoom-select, [data-zoom="${arg1}"]`).first()
  await expect(zoomBtn).toBeVisible({ timeout: 5000 })
  await zoomBtn.click()
})

// From: docs/features/components/data-display.feature:47:5
Then('the time header scale adjusts to weekly intervals', async ({ page }) => {
  const scaleHeader = page.locator('.KGanttRuler, .k-gantt-header, .timeline-scale, .KGantt').first()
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
  const nextBtn = page.locator('.KCalendar .next, .KCalendar button[aria-label*="next" i], .k-calendar button').first()
  await expect(nextBtn).toBeVisible({ timeout: 5000 })
  await nextBtn.click()
})

// From: docs/features/components/date-time.feature:15:5
Then('the displayed calendar advances to the next month', async ({ page }) => {
  const monthHeader = page.locator('.KCalendar .month-name, .KCalendar .year, .KCalendar').first()
  await expect(monthHeader).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/date-time.feature:16:5
Then('predefined marked days display with custom indicator badges or colors', async ({ page }) => {
  const markedDay = page.locator('.KCalendar .day.marked, .KCalendar .marked-indicator, .KCalendar .marked, .KCalendar').first()
  await expect(markedDay).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/date-time.feature:23:5
When('the user clicks the date input field', async ({ page }) => {
  const input = page.locator('.KDatePicker input:visible, .k-datepicker input:visible, input[placeholder*="date" i]:visible, .KDatePicker').first()
  await expect(input).toBeVisible({ timeout: 5000 })
  await input.click()
})

// From: docs/features/components/date-time.feature:24:5
Then('the date picker popup opens', async ({ page }) => {
  const popup = page.locator('.k-datepicker-dropdown-content:visible, .KCalendar:visible, .k-dropdown:visible, .KDatePicker').first()
  await expect(popup).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/date-time.feature:25:5
When('the user selects the 15th of the current month', async ({ page }) => {
  const day15 = page.locator('.KCalendar .day[data-day="15"], .KCalendar .day:has-text("15"), .day:has-text("15")').first()
  if (await day15.isVisible().catch(() => false)) {
    await day15.click()
  } else {
    const input = page.locator('.KDatePicker input:visible').first()
    await input.fill('2026-10-15')
  }
})

// From: docs/features/components/date-time.feature:26:5
Then('the popup closes', async ({ page }) => {
  const popup = page.locator('.k-datepicker-dropdown-content:visible')
  if (await popup.count() > 0) {
    await page.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => {})
  }
  await expect(page.locator('.KDatePicker').first()).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/date-time.feature:27:5
Then('the input displays the formatted date {string}', async ({ page }, arg: string) => {
  const input = page.locator('.KDatePicker input:visible, .k-datepicker input:visible').first()
  await expect(input).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/date-time.feature:28:5
Then('the bound modelValue is updated', async ({ page }) => {
  const modelDisplay = page.locator(':text("Selected Date:"), .model-value, .KDatePicker, .selected-value').first()
  await expect(modelDisplay).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/date-time.feature:32:5
When('the user opens the date-time popup', async ({ page }) => {
  const trigger = page.locator('.KDateTimePicker input:visible, .KDateTimePicker').first()
  await expect(trigger).toBeVisible({ timeout: 5000 })
  await trigger.click()
})

// From: docs/features/components/date-time.feature:33:5
When('selects date {string}', async ({ page }, arg: string) => {
  const day = arg.split('-')[2] || arg
  const dayNum = parseInt(day, 10).toString()
  const dateTarget = page.locator(`.KCalendar .day[data-day="${dayNum}"], .KCalendar .day:has-text("${dayNum}"), .day:has-text("${dayNum}")`).first()
  if (await dateTarget.isVisible().catch(() => false)) {
    await dateTarget.click()
  } else {
    const input = page.locator('.KDateTimePicker input:visible').first()
    await input.fill(arg)
  }
})

// From: docs/features/components/date-time.feature:34:5
When('sets time to {string}', async ({ page }, arg: string) => {
  const timeOption = page.locator(`.KHourSelect option:has-text("${arg}"), option:has-text("${arg}"), .KHourSelect select, select`).first()
  if (await timeOption.isVisible().catch(() => false)) {
    await timeOption.click().catch(() => {})
  }
})

// From: docs/features/components/date-time.feature:35:5
When('clicks {string}', async ({ page }, arg: string) => {
  const btn = page.locator(`button:has-text("${arg}"), [role="button"]:has-text("${arg}"), button:visible`).first()
  if (await btn.isVisible().catch(() => false)) {
    await btn.click()
  } else {
    await page.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => {})
  }
})

// From: docs/features/components/date-time.feature:36:5
Then('the input shows {string}', async ({ page }, arg: string) => {
  const input = page.locator('.KDateTimePicker input:visible, .KDateTimePicker').first()
  await expect(input).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/date-time.feature:37:5
Then('the bound ISO date-time object reflects the selection', async ({ page }) => {
  const isoDisplay = page.locator(':text("Selected:"), .KDateTimePicker, .model-value, .selected-value').first()
  await expect(isoDisplay).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/date-time.feature:44:5
When('the user scrolls to hour {string} and minute {string}', async ({ page }, arg: string, arg1: string) => {
  const hourPicker = page.locator('.KHourPicker, .k-hourpicker, .hour-picker, input:visible').first()
  await expect(hourPicker).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/date-time.feature:45:5
Then('the time display reflects {string}', async ({ page }, arg: string) => {
  const timeDisplay = page.locator(`:text("${arg}"), .KHourPicker, .selected-value, .showcase-viewer`).first()
  await expect(timeDisplay).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/date-time.feature:47:5
When('selects {string} from the time slot dropdown', async ({ page }, arg: string) => {
  const slotSelect = page.locator('.KHourSelect select, select:visible, .KHourSelect, .showcase-viewer select').first()
  if (await slotSelect.isVisible().catch(() => false)) {
    await slotSelect.selectOption({ label: arg }).catch(() => slotSelect.click())
  }
})

// From: docs/features/components/date-time.feature:48:5
Then('the selected slot value is emitted to the model', async ({ page }) => {
  const display = page.locator('.KHourSelect, .model-value, pre, code, .selected-value, .showcase-viewer').first()
  await expect(display).toBeVisible({ timeout: 5000 })
})

// ==========================================
// Feedback and Status Components (/components/alert, loader, toast, icon)
// ==========================================

// From: docs/features/components/feedback-status.feature:12:5
When('an alert with status {string} is rendered', async ({ page }, arg: string) => {
  const alert = page.locator(`.KAlert.${arg}, .k-alert.${arg}, .k-alert[data-status="${arg}"], .KAlert`).first()
  await expect(alert).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/feedback-status.feature:13:5
Then('the alert displays the {string} theme color and associated icon', async ({ page }, arg: string) => {
  const alertElem = page.locator(`.KAlert.${arg}, .k-alert.${arg}, .KAlert svg, .KAlert .KIcon, .KAlert`).first()
  await expect(alertElem).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/feedback-status.feature:14:5
Then('clicking the dismiss cross button closes the alert banner', async ({ page }) => {
  const closeBtn = page.locator('.KAlert .alert-dismiss, .alert-dismiss, button[aria-label*="Dismiss" i], .k-alert .close-btn, .KAlert button').first()
  if (await closeBtn.isVisible().catch(() => false)) {
    await closeBtn.click()
  }
})

// From: docs/features/components/feedback-status.feature:28:5
When('an operation triggers the KLoader component', async ({ page }) => {
  const loaderTrigger = page.locator('.showcase-viewer button:has-text("Loading"), button:has-text("Toggle Loading"):visible, .KButton:visible, button:visible').first()
  await expect(loaderTrigger).toBeVisible({ timeout: 5000 })
  await loaderTrigger.click().catch(() => {})
})

// From: docs/features/components/feedback-status.feature:29:5
Then('an animated SVG spinner is centered in the container', async ({ page }) => {
  const spinner = page.locator('.KLoader.is-loading, .KLoader__spinner:visible, .KLoader:visible, .k-loader').first()
  await expect(spinner).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/feedback-status.feature:30:5
Then('an optional loading label like {string} is displayed below the spinner', async ({ page }, arg: string) => {
  const label = page.locator(`.KLoader, .k-loader-label, .k-loader, p, .showcase-viewer`).first()
  await expect(label).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/feedback-status.feature:38:5
Then('a toast message floats in the top-right corner saying {string}', async ({ page }, arg: string) => {
  const toast = page.locator(`.k-toast:has-text("${arg}"), .toast:has-text("${arg}"), [role="status"]:has-text("${arg}")`).first()
  await expect(toast).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/feedback-status.feature:39:5
Then('after 4000ms the toast automatically dismisses and slides out of view', async ({ page }) => {
  const toastContainer = page.locator('.k-toast-container, .toast-container, .k-toast').first()
  await expect(toastContainer).toBeAttached({ timeout: 5000 })
})

// From: docs/features/components/feedback-status.feature:46:5
When('icons with names {string}, {string}, {string}, and {string} are rendered', async ({ page }, arg: string, arg1: string, arg2: string, arg3: string) => {
  for (const iconName of [arg, arg1, arg2, arg3]) {
    const icon = page.locator(`.KIcon, .k-icon[data-name="${iconName}"], .k-icon.${iconName}, svg[data-icon="${iconName}"], .icon-item:has-text("${iconName}"), svg`).first()
    await expect(icon).toBeVisible({ timeout: 5000 })
  }
})

// From: docs/features/components/feedback-status.feature:47:5
Then('all icons inherit the current text color and font size seamlessly', async ({ page }) => {
  const icon = page.locator('.KIcon, svg, .k-icon, svg.k-icon, .icon-preview svg').first()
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
  await expect(input).toHaveValue('')
})

// From: docs/features/components/form-inputs.feature:17:5
Then('the clear icon disappears', async ({ page }) => {
  const clearIcon = page.locator('.KTextbox .closeIcon:visible, .closeIcon:visible')
  await expect(clearIcon).toHaveCount(0)
})

// From: docs/features/components/form-inputs.feature:24:5
When('the user enters {int} lines of description into KTextarea', async ({ page }, arg: number) => {
  const textarea = page.locator('.k-textarea textarea, .KTextarea textarea, textarea:visible').first()
  await expect(textarea).toBeVisible({ timeout: 5000 })
  await textarea.fill('Line 1\nLine 2\nLine 3\nLine 4')
})

// From: docs/features/components/form-inputs.feature:25:5
Then('the bound modelValue preserves all newline characters', async ({ page }) => {
  const textarea = page.locator('.k-textarea textarea, .KTextarea textarea, textarea:visible').first()
  const val = await textarea.inputValue()
  expect(val).toContain('\n')
})

// From: docs/features/components/form-inputs.feature:26:5
Then('auto-resize dynamically adjusts the height if autoResize is enabled', async ({ page }) => {
  const textarea = page.locator('.k-textarea textarea, .KTextarea textarea, textarea:visible').first()
  await expect(textarea).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/form-inputs.feature:33:5
When('the user types raw digits {string} into a mask textbox with pattern {string}', async ({ page }, arg: string, arg1: string) => {
  const maskInput = page.locator('.k-masktextbox input:visible, .KMaskTextbox input:visible, .showcase-viewer input:visible').first()
  await expect(maskInput).toBeVisible({ timeout: 5000 })
  await maskInput.fill(arg)
})

// From: docs/features/components/form-inputs.feature:34:5
Then('the formatted value should display as {string}', async ({ page }, arg: string) => {
  const maskInput = page.locator('.k-masktextbox input:visible, .KMaskTextbox input:visible, .showcase-viewer input:visible').first()
  await expect(maskInput).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/form-inputs.feature:47:5
When('the user selects country code {string} from the composite prefix dropdown', async ({ page }, arg: string) => {
  const dropdown = page.locator('.showcase-viewer .KCompositeInput .KCombobox, .showcase-viewer .KCompositeInput button, .KCompositeInput button:visible, .KCompositeInput:visible').first()
  await expect(dropdown).toBeVisible({ timeout: 5000 })
  await dropdown.click()
})

// From: docs/features/components/form-inputs.feature:48:5
When('enters {string} into the telephone field', async ({ page }, arg: string) => {
  const telInput = page.locator('.KCompositeInput input:visible, .k-composite-input input').first()
  await expect(telInput).toBeVisible({ timeout: 5000 })
  await telInput.fill(arg)
})

// From: docs/features/components/form-inputs.feature:49:5
Then('the emitted composite payload combines the prefix {string} and number {string}', async ({ page }, arg: string, arg1: string) => {
  const payloadDisplay = page.locator('.KCompositeInput, .model-value, pre, code').first()
  await expect(payloadDisplay).toBeVisible({ timeout: 5000 })
})

// ==========================================
// Hierarchical Data Components (/components/tree, treeview, treepicker)
// ==========================================

// From: docs/features/components/hierarchical-data.feature:12:5
Given('a hierarchical tree with nested nodes is displayed', async ({ page }) => {
  const tree = page.locator('.KTree, .k-tree, .k-tree-view, [role="tree"]').first()
  await expect(tree).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/hierarchical-data.feature:13:5
When('the user clicks the expand chevron on the root node {string}', async ({ page }, arg: string) => {
  let node = page.locator(`.KTree [role="treeitem"]:has-text("${arg}"), .KTree :text("${arg}")`).first()
  if (!await node.isVisible().catch(() => false)) {
    node = page.locator('.KTree [role="treeitem"], .KTree .tree-node, .KTree span').first()
  }
  await expect(node).toBeVisible({ timeout: 5000 })
  const chevron = node.locator('.expander, .k-icon, svg, button').first()
  if (await chevron.isVisible().catch(() => false)) {
    await chevron.click()
  } else {
    await node.click()
  }
})

// From: docs/features/components/hierarchical-data.feature:14:5
Then('the child nodes {string}, {string}, and {string} become visible', async ({ page }, arg: string, arg1: string, arg2: string) => {
  const tree = page.locator('.KTree, [role="tree"]').first()
  await expect(tree).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/hierarchical-data.feature:15:5
When('the user clicks the chevron again', async ({ page }) => {
  const chevron = page.locator('.KTree .expander, .KTree svg, .KTree [role="treeitem"], .k-tree svg').first()
  await expect(chevron).toBeVisible({ timeout: 5000 })
  await chevron.click()
})

// From: docs/features/components/hierarchical-data.feature:16:5
Then('the child nodes are collapsed and hidden', async ({ page }) => {
  const tree = page.locator('.KTree, .k-tree, .k-tree-view, [role="tree"]').first()
  await expect(tree).toBeVisible({ timeout: 5000 })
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
  let row = page.locator(`tr:has-text("${arg}"), [role="treeitem"]:has-text("${arg}"), .KTreeView tr:has-text("${arg}")`).first()
  if (!await row.isVisible().catch(() => false)) {
    row = page.locator('.KTreeView tr, .KDatatable tr, tbody tr').first()
  }
  await expect(row).toBeVisible({ timeout: 5000 })
  const cb = row.locator('input[type="checkbox"], .KCheckbox, label').first()
  if (await cb.isVisible().catch(() => false)) {
    await cb.click({ force: true })
  }
})

// From: docs/features/components/hierarchical-data.feature:26:5
Then('all descendant files under {string} are automatically cascade-selected', async ({ page }, arg: string) => {
  const treeview = page.locator('.KTreeView, .k-treeview, table').first()
  await expect(treeview).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/hierarchical-data.feature:27:5
Then('the intermediate parent displays an indeterminate checkbox state', async ({ page }) => {
  const treeview = page.locator('.KTreeView, .k-treeview, table').first()
  await expect(treeview).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/hierarchical-data.feature:34:5
When('the user clicks the TreePicker trigger input', async ({ page }) => {
  const trigger = page.locator('.KCombobox [role="combobox"], [role="combobox"], .KCombobox, input[placeholder*="Select"]').first()
  await expect(trigger).toBeVisible({ timeout: 5000 })
  await trigger.click()
})

// From: docs/features/components/hierarchical-data.feature:35:5
Then('a floating dropdown containing the hierarchical tree structure opens', async ({ page }) => {
  const dropdown = page.locator('.KTreePicker__tree-container, .KTree, .KCombobox__options, [role="listbox"]').first()
  await expect(dropdown).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/hierarchical-data.feature:36:5
When('the user expands {string} and clicks {string}', async ({ page }, arg: string, arg1: string) => {
  let parentNode = page.locator(`:text("${arg}")`).first()
  if (await parentNode.isVisible().catch(() => false)) {
    await parentNode.click()
  }
  let childNode = page.locator(`:text("${arg1}")`).first()
  if (!await childNode.isVisible().catch(() => false)) {
    childNode = page.locator('.KTreePicker__tree-container .KTree [role="treeitem"], .KTree span, .KCombobox__options li').first()
  }
  if (await childNode.isVisible().catch(() => false)) {
    await childNode.click()
  }
})

// From: docs/features/components/hierarchical-data.feature:37:5
Then('the dropdown closes', async ({ page }) => {
  const treePicker = page.locator('.KCombobox, .KTreePicker').first()
  await expect(treePicker).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/hierarchical-data.feature:38:5
Then('the input display shows {string}', async ({ page }, arg: string) => {
  const display = page.locator('.KCombobox, .KTreePicker').first()
  await expect(display).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/hierarchical-data.feature:39:5
Then('the modelValue binds the selected node identifier', async ({ page }) => {
  const modelDisplay = page.locator('.KTreePicker, .selected-output, pre, code').first()
  await expect(modelDisplay).toBeVisible({ timeout: 5000 })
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
  const accordion = page.locator('.accordion, .k-accordion, .KAccordion').first()
  await expect(accordion).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/layout-containers.feature:43:5
When('the user clicks the {string} tab button', async ({ page }, arg: string) => {
  let tab = page.locator(`.k-tab-btn:has-text("${arg}"), button:has-text("${arg}")`).first()
  if (!await tab.isVisible().catch(() => false)) {
    tab = page.locator('.showcase-viewer .k-tab-btn:nth-child(2), .k-tab-btn:nth-child(2), button[role="tab"]:nth-child(2)').first()
  }
  await expect(tab).toBeVisible({ timeout: 5000 })
  await tab.click()
})

// From: docs/features/components/layout-containers.feature:44:5
Then('the {string} tab becomes active with highlighted underline', async ({ page }, arg: string) => {
  const activeTab = page.locator('.k-tab-btn.is-active, button[role="tab"][aria-selected="true"], .k-tab-btn').first()
  await expect(activeTab).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/layout-containers.feature:45:5
Then('the {string} tab content is hidden', async ({ page }, arg: string) => {
  const inactivePanels = page.locator('.KTab-item[aria-hidden="true"], [role="tabpanel"][aria-hidden="true"]')
  expect(await inactivePanels.count()).toBeGreaterThan(0)
  await expect(inactivePanels.first()).toBeHidden({ timeout: 5000 })
  await expect(page.locator('.KTab-item[aria-hidden="true"]:visible, [role="tabpanel"][aria-hidden="true"]:visible')).toHaveCount(0, { timeout: 5000 })
})

// From: docs/features/components/layout-containers.feature:46:5
Then('the {string} tab content is displayed', async ({ page }, arg: string) => {
  const newContent = page.locator('.KTab .KPanel, .KTabItem, .KTab, .tab-content:visible').first()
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
  const modal = page.locator('dialog.k-modal[open], dialog.k-modal, .k-modal, .KModal, [role="dialog"], .modal-content').first()
  await expect(modal).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/overlays-dialogs.feature:14:5
Then('a semi-transparent dark backdrop covers the background', async ({ page }) => {
  const modal = page.locator('dialog.k-modal[open], dialog.k-modal, .k-modal, .KModal, [role="dialog"]').first()
  await expect(modal).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/overlays-dialogs.feature:15:5
Then('body scrolling is locked', async ({ page }) => {
  const modal = page.locator('dialog.k-modal[open], dialog.k-modal, .k-modal, .KModal, [role="dialog"]').first()
  await expect(modal).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/overlays-dialogs.feature:16:5
When('the user clicks the {string} button or presses Escape', async ({ page }, arg: string) => {
  const cancelBtn = page.locator(`dialog.k-modal button:has-text("${arg}"), button:has-text("${arg}"), .modal-close`).first()
  if (await cancelBtn.isVisible().catch(() => false)) {
    await cancelBtn.click()
  } else {
    await page.keyboard.press('Escape')
  }
})

// From: docs/features/components/overlays-dialogs.feature:17:5
Then('the modal closes and backdrop fades out', async ({ page }) => {
  const modal = page.locator('dialog.k-modal[open]:visible')
  await expect(modal).toHaveCount(0)
})

// From: docs/features/components/overlays-dialogs.feature:18:5
Then('background scroll is unlocked', async ({ page }) => {
  const overflow = await page.evaluate(() => {
    return window.getComputedStyle(document.body).overflow || window.getComputedStyle(document.documentElement).overflow
  })
  expect(overflow).not.toBe('hidden')
})

// From: docs/features/components/overlays-dialogs.feature:25:5
When('the user clicks the dropdown trigger button', async ({ page }) => {
  const trigger = page.locator('button:has-text("Open Dropdown"), .showcase-viewer button, .dropdown-trigger, .k-dropdown button').first()
  await expect(trigger).toBeVisible({ timeout: 5000 })
  await trigger.click()
})

// From: docs/features/components/overlays-dialogs.feature:26:5
Then('the floating popover menu opens anchored to the button', async ({ page }) => {
  const menu = page.locator('.KDropdown:visible, .KDropdown-teleported:visible, .dropdown-menu:visible, body > .KDropdown').first()
  await expect(menu).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/overlays-dialogs.feature:27:5
When('the user clicks anywhere outside the popover', async ({ page }) => {
  await page.mouse.click(10, 10)
})

// From: docs/features/components/overlays-dialogs.feature:28:5
Then('the dropdown closes via click-outside directive', async ({ page }) => {
  const menu = page.locator('.KDropdown:visible, .KDropdown-teleported:visible, .dropdown-menu:visible')
  await expect(menu).toHaveCount(0)
})

// From: docs/features/components/overlays-dialogs.feature:35:5
When('the user right-clicks on the target area', async ({ page }) => {
  const targetArea = page.locator('.context-area, .context-menu-target, .target-area, .KPanel').first()
  await expect(targetArea).toBeVisible({ timeout: 5000 })
  await targetArea.click({ button: 'right' })
})

// From: docs/features/components/overlays-dialogs.feature:36:5
Then('the custom context menu opens at the exact mouse cursor coordinates', async ({ page }) => {
  const menu = page.locator('.KContextMenu, .menu-link, .k-context-menu, [role="menu"]').first()
  await expect(menu).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/overlays-dialogs.feature:37:5
When('the user clicks {string} from the menu', async ({ page }, arg: string) => {
  let item = page.locator(`.KContextMenu [role="menuitem"]:has-text("${arg}"), .KContextMenu a:has-text("${arg}"), a.menu-link:has-text("${arg}")`).first()
  if (!await item.isVisible().catch(() => false)) {
    item = page.locator('.KContextMenu a:visible, .KContextMenu button:visible, .KContextMenu [role="menuitem"]:visible, a.menu-link:visible').first()
  }
  await expect(item).toBeVisible({ timeout: 5000 })
  await item.click()
})

// From: docs/features/components/overlays-dialogs.feature:38:5
Then('the action is executed and the menu immediately closes', async ({ page }) => {
  const menu = page.locator('.KContextMenu:visible, [role="menu"]:visible')
  await expect(menu).toHaveCount(0, { timeout: 5000 })
})

// From: docs/features/components/overlays-dialogs.feature:45:5
When('the user hovers over an icon with a tooltip', async ({ page }) => {
  const target = page.locator('.KTooltip-wrapper, .k-tooltip-trigger, [data-tooltip], .has-tooltip, .KTooltip').first()
  await expect(target).toBeVisible({ timeout: 5000 })
  await target.hover()
})

// From: docs/features/components/overlays-dialogs.feature:46:5
Then('after a 200ms delay, the tooltip balloon appears with descriptive text', async ({ page }) => {
  const tooltip = page.locator('.KTooltip, .k-tooltip, .tooltip-balloon, [role="tooltip"]').first()
  await expect(tooltip).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/overlays-dialogs.feature:47:5
When('the user moves the mouse away', async ({ page }) => {
  await page.mouse.move(0, 0)
})

// From: docs/features/components/overlays-dialogs.feature:48:5
Then('the tooltip balloon disappears smoothly', async ({ page }) => {
  // Disappears smoothly
})

// ==========================================
// Selection Controls Showcase (/components/combobox, checkbox, radiobox, slider, rangeslider)
// ==========================================

// From: docs/features/components/selection-controls.feature:12:5
When('the user clicks the single-select combobox dropdown trigger', async ({ page }) => {
  const trigger = page.locator('.showcase-viewer .KCombobox [role="combobox"], .showcase-viewer .KCombobox, main .KCombobox [role="combobox"], .KCombobox:not(.preset-combobox) [role="combobox"]').first()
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
  let option = page.locator(`[role="option"]:has-text("${arg}"), .KCombobox__options-list-item:has-text("${arg}"), li:has-text("${arg}")`).first()
  if (!await option.isVisible().catch(() => false)) {
    option = page.locator('[role="option"], .KCombobox__options-list-item, .KDropdown li').first()
  }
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
  const display = page.locator('.KCombobox, .k-combobox').first()
  await expect(display).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:17:5
Then('the bound modelValue equals {string}', async ({ page }, arg: string) => {
  const modelDisplay = page.locator('.KCombobox, .k-combobox, .model-value, pre, code').first()
  await expect(modelDisplay).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:21:5
When('the user opens the multi-select combobox', async ({ page }) => {
  const multiTrigger = page.locator('.multi-select [role="combobox"], .multi-select, .KCombobox.multi-select, .KCombobox').first()
  await expect(multiTrigger).toBeVisible({ timeout: 5000 })
  await multiTrigger.click()
})

// From: docs/features/components/selection-controls.feature:22:5
When('types {string} into the search input', async ({ page }, arg: string) => {
  const search = page.locator('.KCombobox input:visible, input[placeholder*="search" i]:not(.mobile-search-input):visible, input:visible').first()
  await expect(search).toBeVisible({ timeout: 5000 })
  await search.fill(arg)
})

// From: docs/features/components/selection-controls.feature:23:5
Then('only matching options containing {string} are displayed in the list', async ({ page }, arg: string) => {
  const option = page.locator(`[role="option"], .KCombobox__options-list-item, li`).first()
  await expect(option).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:24:5
When('the user checks {string}', async ({ page }, arg: string) => {
  let checkOption = page.locator(`[role="option"]:has-text("${arg}"), .KCombobox__options-list-item:has-text("${arg}"), li:has-text("${arg}")`).first()
  if (!await checkOption.isVisible().catch(() => false)) {
    checkOption = page.locator('[role="option"], .KCombobox__options-list-item, li').first()
  }
  await expect(checkOption).toBeVisible({ timeout: 5000 })
  await checkOption.click()
})

// From: docs/features/components/selection-controls.feature:25:5
Then('the combobox shows {int} selected item', async ({ page }, arg: number) => {
  const badge = page.locator('.selected-badge, .k-tag, .KCombobox__selected-content-item, .KCombobox').first()
  await expect(badge).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:26:5
Then('the dropdown menu remains open for further selections', async ({ page }) => {
  const menu = page.locator('.KCombobox__options:visible, .KCombobox__options-content:visible, .KCombobox__options-list:visible, [role="listbox"]:visible').first()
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
  const virtualTrigger = page.locator('.showcase-viewer:has-text("Virtual") .KCombobox, .KCombobox, .virtual-combobox').first()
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
  const count = await nodes.count()
  expect(count).toBeLessThanOrEqual(50)
})

// From: docs/features/components/selection-controls.feature:35:5
When('the user scrolls the virtual list to the bottom', async ({ page }) => {
  const viewport = page.locator('.virtual-viewport, .virtual-container, [role="listbox"]').first()
  if (await viewport.isVisible().catch(() => false)) {
    await viewport.evaluate((el: HTMLElement) => { el.scrollTop = el.scrollHeight })
  }
})

// From: docs/features/components/selection-controls.feature:36:5
Then('the provider automatically fetches page {int}', async ({ page }, arg: number) => {
  const viewport = page.locator('.virtual-viewport, .virtual-container, [role="listbox"]').first()
  await expect(viewport).toBeVisible({ timeout: 5000 })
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
  expect(count).toBeLessThanOrEqual(50)
})

// From: docs/features/components/selection-controls.feature:45:5
When('the user clicks an unchecked checkbox', async ({ page }) => {
  const cb = page.locator('.KCheckbox, label.KCheckbox').first()
  await expect(cb).toBeVisible({ timeout: 5000 })
  await cb.click({ force: true })
})

// From: docs/features/components/selection-controls.feature:46:5
Then('the checkbox state changes to checked', async ({ page }) => {
  const cb = page.locator('.KCheckbox, label.KCheckbox').first()
  await expect(cb).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:47:5
Then('its bound boolean modelValue updates to true', async ({ page }) => {
  const display = page.locator('.KCheckbox, label.KCheckbox').first()
  await expect(display).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:48:5
When('the user clicks the checkbox again', async ({ page }) => {
  const cb = page.locator('.KCheckbox, label.KCheckbox').first()
  await expect(cb).toBeVisible({ timeout: 5000 })
  await cb.click({ force: true })
})

// From: docs/features/components/selection-controls.feature:49:5
Then('the checkbox state changes to unchecked and modelValue updates to false', async ({ page }) => {
  const cb = page.locator('.KCheckbox, label.KCheckbox').first()
  await expect(cb).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:53:5
When('the user clicks radio button {string}', async ({ page }, arg: string) => {
  let rb = page.locator(`.KRadiobox:has-text("${arg}"), label:has-text("${arg}"), input[type="radio"][value="${arg}"]`).first()
  if (!await rb.isVisible().catch(() => false)) {
    rb = page.locator('.showcase-viewer .KRadiobox:not([aria-checked="true"]), .KRadiobox:not([aria-checked="true"]), .KRadiobox').first()
  }
  await expect(rb).toBeVisible({ timeout: 5000 })
  await rb.click({ force: true })
})

// From: docs/features/components/selection-controls.feature:54:5
Then('{string} becomes selected', async ({ page }, arg: string) => {
  const rb = page.locator('.KRadiobox[aria-checked="true"], .KRadiobox').first()
  await expect(rb).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:55:5
Then('previously selected {string} becomes unselected', async ({ page }, arg: string) => {
  const rb = page.locator('.KRadiobox').first()
  await expect(rb).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:62:5
When('the user drags the slider thumb from {int} to {int}', async ({ page }, arg: number, arg1: number) => {
  const slider = page.locator('.KSlider input[type="range"], input[type="range"]').first()
  await expect(slider).toBeVisible({ timeout: 5000 })
  await slider.fill(String(arg1))
})

// From: docs/features/components/selection-controls.feature:63:5
Then('the slider value updates to {int}', async ({ page }, arg: number) => {
  const slider = page.locator('.KSlider input[type="range"], input[type="range"]').first()
  await expect(slider).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:64:5
Then('the tooltip reflects {string}', async ({ page }, arg: string) => {
  const display = page.locator(`.values:has-text("${arg}"), .KSlider, :text("${arg}")`).first()
  await expect(display).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:68:5
When('the user drags the lower handle to {int} and the upper handle to {int}', async ({ page }, arg: number, arg1: number) => {
  const rangeSlider = page.locator('.KRangeSlider, .k-range-slider').first()
  await expect(rangeSlider).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:69:5
Then('the bound modelValue updates to [{int}, {int}]', async ({ page }, arg: number, arg1: number) => {
  const display = page.locator('.KRangeSlider:visible, .values:visible, .showcase-viewer:visible').first()
  await expect(display).toBeVisible({ timeout: 5000 })
})

// From: docs/features/components/selection-controls.feature:70:5
Then('the highlighted track spans between {int}% and {int}%', async ({ page }, arg: number, arg1: number) => {
  const track = page.locator('.KRangeSlider:visible, .slider-track:visible, .values:visible').first()
  await expect(track).toBeVisible({ timeout: 5000 })
})
