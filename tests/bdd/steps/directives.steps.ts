import { createBdd } from 'playwright-bdd'
import { expect } from '@playwright/test'

const { Given, When, Then } = createBdd()

// ==========================================
// Click Outside Directive (/directives/click-outside)
// ==========================================

Given('a popup container is open with directive v-click-outside', async ({ page }) => {
  const trigger = page.locator('.tooltip-container button.tooltip-trigger').first()
  await expect(trigger).toBeVisible({ timeout: 5000 })
  await trigger.click()
  const popup = page.locator('.tooltip-container .tooltip:visible').first()
  await expect(popup).toBeVisible({ timeout: 5000 })
})

When('the user clicks inside the boundaries of the popup', async ({ page }) => {
  const popup = page.locator('.tooltip-container .tooltip:visible').first()
  await expect(popup).toBeVisible({ timeout: 5000 })
  await popup.click({ position: { x: 10, y: 10 } })
})

Then('the popup remains open', async ({ page }) => {
  const popup = page.locator('.tooltip-container .tooltip:visible').first()
  await expect(popup).toBeVisible({ timeout: 5000 })
})

When('the user clicks anywhere on the document outside the popup container', async ({ page }) => {
  await page.mouse.click(10, 10)
})

Then('the popup triggers its dismiss callback and closes', async ({ page }) => {
  const popup = page.locator('.tooltip-container .tooltip:visible')
  await expect(popup).toHaveCount(0, { timeout: 5000 })
})

Given('a toggle button has an ignore attribute or class for the click-outside handler', async ({ page }) => {
  const trigger = page.locator('.dropdown-container button.dropdown-trigger').first()
  await expect(trigger).toBeVisible({ timeout: 5000 })
  const menu = page.locator('.dropdown-container .dropdown-menu:visible')
  if (await menu.count() === 0) {
    await trigger.click()
    await expect(menu).toBeVisible({ timeout: 5000 })
  }
})

When('the user clicks the toggle button while the dropdown is open', async ({ page }) => {
  const trigger = page.locator('.dropdown-container button.dropdown-trigger').first()
  await expect(trigger).toBeVisible({ timeout: 5000 })
  await trigger.click()
})

Then('the dropdown toggles closed cleanly without double-trigger conflicts', async ({ page }) => {
  const menu = page.locator('.dropdown-container .dropdown-menu:visible')
  await expect(menu).toHaveCount(0, { timeout: 5000 })
})

// ==========================================
// Form Validation Directive (/directives/validation)
// ==========================================

const getValidationFieldWrapper = (page: any, labelMatch: string) =>
  page.locator('.validation-showcase .field-wrapper').filter({ hasText: labelMatch }).first()

When('the user leaves the {string} textbox empty and blurs the field', async ({ page }, field: string) => {
  const wrapper = getValidationFieldWrapper(page, field)
  const input = wrapper.locator('.KTextbox input:visible').first()
  await expect(input).toBeVisible({ timeout: 5000 })
  await input.focus()
  await input.fill('')
  await input.blur()
})

Then('the textbox displays an {string} border color', async ({ page }, state: string) => {
  const wrapper = getValidationFieldWrapper(page, 'Full Name')
  const textbox = wrapper.locator(`.KTextbox.is-${state}:visible`).first()
  await expect(textbox).toBeVisible({ timeout: 5000 })
})

Then('the validation message displays {string}', async ({ page }, msg: string) => {
  const wrapper = getValidationFieldWrapper(page, 'Full Name')
  const textLocator = wrapper.locator(`.validation-text:has-text("${msg}"):visible`).first()
  await expect(textLocator).toBeVisible({ timeout: 5000 })
})

When('the user types {string} into the field', async ({ page }, text: string) => {
  const wrapper = getValidationFieldWrapper(page, 'Full Name')
  const input = wrapper.locator('.KTextbox input:visible').first()
  await expect(input).toBeVisible({ timeout: 5000 })
  await input.fill(text)
  await input.blur()
})

Then('the validation state switches to {string}', async ({ page }, state: string) => {
  const wrapper = getValidationFieldWrapper(page, 'Full Name')
  const textbox = wrapper.locator(`.KTextbox.is-${state}:visible`).first()
  await expect(textbox).toBeVisible({ timeout: 5000 })
})

Then('the validation text changes to {string}', async ({ page }, text: string) => {
  const wrapper = getValidationFieldWrapper(page, 'Full Name')
  const textLocator = wrapper.locator(`.validation-text:has-text("${text}"):visible`).first()
  await expect(textLocator).toBeVisible({ timeout: 5000 })
})

When('an input enters state {string} with message {string}', async ({ page }, state: string, msg: string) => {
  const sandboxTab = page.locator('.validation-showcase .k-tab-btn[role="tab"]:has-text("Interactive Sandbox")').first()
  await expect(sandboxTab).toBeVisible({ timeout: 5000 })
  await sandboxTab.click()

  const stateTrigger = page.locator('.showcase-validation-controls .state-selector [role="combobox"]').first()
  await expect(stateTrigger).toBeVisible({ timeout: 5000 })
  await stateTrigger.click()
  const stateLabel = state.charAt(0).toUpperCase() + state.slice(1).toLowerCase()
  const option = page.locator(`.KCombobox__options-list-item:has-text("${stateLabel}"):visible`).first()
  await expect(option).toBeVisible({ timeout: 5000 })
  await option.click()

  const msgInput = page.locator('.showcase-validation-controls .message-input input:visible').first()
  await expect(msgInput).toBeVisible({ timeout: 5000 })
  await msgInput.fill(msg)
  await msgInput.blur()
})

Then('the input borders and icons reflect the {string} theme', async ({ page }, theme: string) => {
  const input = page.locator(`.sandbox-preview-card .KTextbox.is-${theme}:visible`).first()
  await expect(input).toBeVisible({ timeout: 5000 })
})

Then('the helper text beneath the input reads {string}', async ({ page }, text: string) => {
  const textLocator = page.locator(`.sandbox-preview-card .validation-text:has-text("${text}"):visible`).first()
  await expect(textLocator).toBeVisible({ timeout: 5000 })
})

When('the user types {string} into the unique username input', async ({ page }, username: string) => {
  const asyncTab = page.locator('.validation-showcase .k-tab-btn[role="tab"]:has-text("Async Server Validation")').first()
  await expect(asyncTab).toBeVisible({ timeout: 5000 })
  await asyncTab.click()

  const wrapper = getValidationFieldWrapper(page, 'Check Username Availability')
  const input = wrapper.locator('.KTextbox input:visible').first()
  await expect(input).toBeVisible({ timeout: 5000 })
  await input.fill(username)
})

Then('a debounced loader icon appears inside the input', async ({ page }) => {
  const wrapper = getValidationFieldWrapper(page, 'Check Username Availability')
  const loader = wrapper.locator('.KTextbox .KLoader.is-loading:visible, .KTextbox .loading:visible').first()
  await expect(loader).toBeVisible({ timeout: 5000 })
})

When('the async check resolves with conflict', async ({ page }) => {
  await page.waitForTimeout(600)
})

Then('the state switches to {string}', async ({ page }, state: string) => {
  const wrapper = getValidationFieldWrapper(page, 'Check Username Availability')
  const input = wrapper.locator(`.KTextbox.is-${state}:visible`).first()
  await expect(input).toBeVisible({ timeout: 5000 })
})

Then('the validationText shows {string}', async ({ page }, msg: string) => {
  const wrapper = getValidationFieldWrapper(page, 'Check Username Availability')
  const textLocator = wrapper.locator(`.validation-text:has-text("${msg}"):visible`).first()
  await expect(textLocator).toBeVisible({ timeout: 5000 })
})
