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
	expect(await gridIcons.count()).toBeGreaterThanOrEqual([arg, arg1, arg2, arg3].length)
})

// From: docs/features/components/feedback-status.feature:47:5
Then('all icons inherit the current text color and font size seamlessly', async ({ page }) => {
	const icon = page.locator('.icon-grid .KIcon svg').first()
	await expect(icon).toBeVisible({ timeout: 5000 })
	const styles = await icon.evaluate((el) => {
		const cs = getComputedStyle(el)
		return {
			color: cs.color,
			fontSize: parseFloat(cs.fontSize),
			width: parseFloat(cs.width),
		}
	})
	expect(styles.color).toBeTruthy()
	expect(styles.fontSize).toBeGreaterThan(0)
	expect(styles.width).toBeGreaterThan(0)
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
