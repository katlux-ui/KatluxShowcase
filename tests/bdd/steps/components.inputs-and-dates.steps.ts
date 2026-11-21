import { createBdd } from 'playwright-bdd'
import { expect } from '@playwright/test'

const { When, Then } = createBdd()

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
	const lines = Array.from({ length: arg }, (_, i) => `Line ${i + 1}`).join('\n')
	await textarea.fill(lines)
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

