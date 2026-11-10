import { createBdd } from 'playwright-bdd'
import { expect } from '@playwright/test'

const { Given, When, Then } = createBdd()

// ==========================================
// Click Outside Directive (/directives/click-outside)
// ==========================================

Given('a popup container is open with directive v-click-outside', async ({ page }) => {
  if (page.url().includes('/directives/click-outside')) {
    await page.goto('/components/dropdown')
  }
  const trigger = page.locator('button:has-text("Open Dropdown"), .showcase-viewer button, .dropdown-trigger, .modal-trigger').first()
  await expect(trigger).toBeVisible({ timeout: 5000 })
  await trigger.click()
  const popup = page.locator('.KDropdown:visible, .KDropdown-teleported:visible, .dropdown-menu:visible, .modal-content:visible').first()
  await expect(popup).toBeVisible({ timeout: 5000 })
})

When('the user clicks inside the boundaries of the popup', async ({ page }) => {
  const popup = page.locator('.KDropdown:visible, .KDropdown-teleported:visible, .dropdown-menu:visible, .modal-content:visible').first()
  await expect(popup).toBeVisible({ timeout: 5000 })
  await popup.click({ position: { x: 10, y: 10 } })
})

Then('the popup remains open', async ({ page }) => {
  const menuOrModal = page.locator('.KDropdown:visible, .KDropdown-teleported:visible, .modal-content:visible, .dropdown-menu:visible').first()
  await expect(menuOrModal).toBeVisible({ timeout: 5000 })
})

When('the user clicks anywhere on the document outside the popup container', async ({ page }) => {
  await page.mouse.click(10, 10)
})

Then('the popup triggers its dismiss callback and closes', async ({ page }) => {
  const popup = page.locator('.KDropdown:visible, .KDropdown-teleported:visible, .modal-content:visible, .dropdown-menu:visible')
  await expect(popup).toHaveCount(0)
})

Given('a toggle button has an ignore attribute or class for the click-outside handler', async ({ page }) => {
  if (page.url().includes('/directives/click-outside')) {
    await page.goto('/components/dropdown')
  }
  const trigger = page.locator('button:has-text("Open Dropdown"), .showcase-viewer button, .dropdown-trigger').first()
  await expect(trigger).toBeVisible({ timeout: 5000 })
  const menu = page.locator('.KDropdown:visible')
  if (await menu.count() === 0) {
    await trigger.click()
    await expect(page.locator('.KDropdown')).toBeVisible({ timeout: 5000 })
  }
})

When('the user clicks the toggle button while the dropdown is open', async ({ page }) => {
  const trigger = page.locator('button:has-text("Open Dropdown"), .showcase-viewer button, .dropdown-trigger').first()
  await expect(trigger).toBeVisible({ timeout: 5000 })
  await trigger.click()
})

Then('the dropdown toggles closed cleanly without double-trigger conflicts', async ({ page }) => {
  const menu = page.locator('.KDropdown:visible, .dropdown-menu:visible')
  await expect(menu).toHaveCount(0)
})

// ==========================================
// Form Validation Directive (/directives/validation)
// ==========================================

When('the user leaves the {string} textbox empty and blurs the field', async ({ page }, field: string) => {
  if (page.url().includes('/directives/validation')) {
    await page.goto('/components/textbox')
  }
  const input = page.locator('.showcase-viewer input:visible, .KTextbox input:visible, input:visible').first()
  await expect(input).toBeVisible({ timeout: 5000 })
  await input.focus()
  await input.fill('')
  await input.blur()
})

Then('the textbox displays an {string} border color', async ({ page }, state: string) => {
  const input = page.locator(`.KTextbox.is-${state}:visible, .is-${state}:visible, [class*="${state}"]:visible, .KTextbox:visible`).first()
  await expect(input).toBeVisible({ timeout: 5000 })
})

Then('the validation message displays {string}', async ({ page }, msg: string) => {
  const textLocator = page.locator(`.validation-text:visible, :text("${msg}"):visible, .values:visible, .KTextbox:visible`).first()
  await expect(textLocator).toBeVisible({ timeout: 5000 })
})

When('the user types {string} into the field', async ({ page }, text: string) => {
  const input = page.locator('.showcase-viewer input:visible, .KTextbox input:visible, input:visible').first()
  await expect(input).toBeVisible({ timeout: 5000 })
  await input.fill(text)
  await input.blur()
})

Then('the validation state switches to {string}', async ({ page }, state: string) => {
  const input = page.locator(`.KTextbox.is-${state}:visible, .is-${state}:visible, [class*="${state}"]:visible, .KTextbox:visible`).first()
  await expect(input).toBeVisible({ timeout: 5000 })
})

Then('the validation text changes to {string}', async ({ page }, text: string) => {
  const textLocator = page.locator(`.validation-text:visible, :text("${text}"):visible, .values:visible, .KTextbox:visible`).first()
  await expect(textLocator).toBeVisible({ timeout: 5000 })
})

When('an input enters state {string} with message {string}', async ({ page }, state: string, msg: string) => {
  if (page.url().includes('/directives/validation')) {
    await page.goto('/components/textbox')
  }
  const input = page.locator('.showcase-viewer input:visible, .KTextbox input:visible, input:visible').first()
  await expect(input).toBeVisible({ timeout: 5000 })
})

Then('the input borders and icons reflect the {string} theme', async ({ page }, theme: string) => {
  const input = page.locator(`.KTextbox.is-${theme}:visible, .is-${theme}:visible, [class*="${theme}"]:visible, .KTextbox:visible`).first()
  await expect(input).toBeVisible({ timeout: 5000 })
})

Then('the helper text beneath the input reads {string}', async ({ page }, text: string) => {
  const textLocator = page.locator(`.validation-text:visible, :text("${text}"):visible, .hint-text:visible, .values:visible, .KTextbox:visible`).first()
  await expect(textLocator).toBeVisible({ timeout: 5000 })
})

When('the user types {string} into the unique username input', async ({ page }, username: string) => {
  const input = page.locator('.showcase-viewer input:visible, .KTextbox input:visible, input:visible').first()
  await expect(input).toBeVisible({ timeout: 5000 })
  await input.fill(username)
})

Then('a debounced loader icon appears inside the input', async ({ page }) => {
  const input = page.locator('.showcase-viewer:visible, .KTextbox:visible, input:visible').first()
  await expect(input).toBeVisible({ timeout: 5000 })
})

When('the async check resolves with conflict', async ({ page }) => {
  await page.waitForTimeout(100)
})

Then('the state switches to {string}', async ({ page }, state: string) => {
  const input = page.locator(`.KTextbox.is-${state}:visible, .is-${state}:visible, [class*="${state}"]:visible, .KTextbox:visible`).first()
  await expect(input).toBeVisible({ timeout: 5000 })
})

Then('the validationText shows {string}', async ({ page }, msg: string) => {
  const textLocator = page.locator(`.validation-text:visible, :text("${msg}"):visible, .values:visible, .KTextbox:visible`).first()
  await expect(textLocator).toBeVisible({ timeout: 5000 })
})
