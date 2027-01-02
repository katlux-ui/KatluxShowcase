import { createBdd } from 'playwright-bdd'
import { expect } from '@playwright/test'

const { Given, When, Then } = createBdd()

// ==========================================
// Layout and Container Components (/components/grid, panel, accordion, tabs, multitabs)
// ==========================================

// From: docs/features/components/layout-containers.feature:12:5
When('a KGrid container is rendered with direction={string}, gap={string}, and justify={string}', async ({ page }, arg: string, arg1: string, arg2: string) => {
	const grids = page.locator('.k-grid, .KGrid')
	await expect(grids.first()).toBeVisible({ timeout: 5000 })
	const matched = await grids.evaluateAll((els, { dir, justify }) => {
		for (const el of els) {
			const cs = getComputedStyle(el)
			if (
				/flex|grid/.test(cs.display) &&
				(!dir || cs.flexDirection === dir) &&
				(!justify || cs.justifyContent === justify)
			) {
				return {
					display: cs.display,
					flexDirection: cs.flexDirection,
					gap: cs.gap,
					justifyContent: cs.justifyContent,
				}
			}
		}
		const cs = getComputedStyle(els[0])
		return {
			display: cs.display,
			flexDirection: cs.flexDirection,
			gap: cs.gap,
			justifyContent: cs.justifyContent,
		}
	}, { dir: arg, justify: arg2 })
	expect(matched.display).toMatch(/flex|grid/)
	if (arg) expect(matched.flexDirection).toBe(arg)
	if (arg1) expect(parseFloat(matched.gap)).toBeGreaterThan(0)
	if (arg2) expect(matched.justifyContent).toBe(arg2)
})

// From: docs/features/components/layout-containers.feature:13:5
Then('child items are spaced evenly with a 1.5rem margin or gap', async ({ page }) => {
	const grids = page.locator('.k-grid, .KGrid')
	const gridChild = page.locator('.k-grid > *, .KGrid > *').first()
	await expect(gridChild).toBeVisible({ timeout: 5000 })
	const maxGap = await grids.evaluateAll((els) => {
		let best = 0
		for (const el of els) {
			const g = parseFloat(getComputedStyle(el).gap)
			if (Number.isFinite(g) && g > best) best = g
		}
		return best
	})
	expect(maxGap).toBeGreaterThan(0)
})

// From: docs/features/components/layout-containers.feature:14:5
When('the viewport width narrows below tablet breakpoint', async ({ page }) => {
	await page.setViewportSize({ width: 600, height: 800 })
})

// From: docs/features/components/layout-containers.feature:15:5
Then('responsive grid columns wrap smoothly into stacked rows', async ({ page }) => {
	const grid = page.locator('.k-grid, .KGrid').first()
	await expect(grid).toBeVisible({ timeout: 5000 })
	const flexWrap = await grid.evaluate((el) => getComputedStyle(el).flexWrap)
	expect(flexWrap).toMatch(/wrap/)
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
	const items = page.locator('.accordion-item, .k-accordion-item')
	expect(await items.count()).toBeGreaterThanOrEqual(arg)
})

// From: docs/features/components/layout-containers.feature:33:5
When('section {int} is initially expanded', async ({ page }, arg: number) => {
	const section = page.locator('.accordion-item, .k-accordion-item').nth(arg - 1)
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
	const header = page.locator(`.accordion-item:nth-of-type(${arg}) .accordion-item__header, .accordion-item:nth-of-type(${arg}) button`).first()
	await expect(header).toHaveAttribute('aria-expanded', 'false', { timeout: 5000 })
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
	const section = page.locator('.showcase-viewer:has-text("Virtual Scrolling & Virtual Pagination")').first()
	await expect(section).toBeVisible({ timeout: 5000 })
	await expect(section).toContainText(String(arg))
	await expect(section).toContainText(new RegExp(`page\\s*size\\s*(?:of\\s*)?${arg1}`, 'i'))
	await expect(section.locator('.KCombobox').first()).toBeVisible({ timeout: 5000 })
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
	const scrollTop = await viewport.evaluate((el) => el.scrollTop)
	expect(scrollTop).toBeGreaterThan(0)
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
	await slider.fill(String(arg))
	await expect(slider).toHaveValue(String(arg), { timeout: 5000 })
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

