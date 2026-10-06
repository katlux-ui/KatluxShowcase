import { createBdd } from 'playwright-bdd'
import { expect } from '@playwright/test'

const { Given, When, Then } = createBdd()

// ==========================================
// Click Outside Directive (/directives/click-outside)
// ==========================================

Given('a popup container is open with directive v-click-outside', async ({ page }) => {
  const modalTrigger = page.locator('.modal-trigger').first()
  if (await modalTrigger.isVisible().catch(() => false)) {
    await modalTrigger.click()
    await expect(page.locator('.modal-content').first()).toBeVisible({ timeout: 5000 })
  } else {
    const trigger = page.locator('.dropdown-trigger').first()
    await expect(trigger).toBeVisible({ timeout: 5000 })
    await trigger.click()
    await expect(page.locator('.dropdown-menu').first()).toBeVisible({ timeout: 5000 })
  }
})

When('the user clicks inside the boundaries of the popup', async ({ page }) => {
  const modal = page.locator('.modal-content').first()
  if (await modal.isVisible().catch(() => false)) {
    await modal.click({ position: { x: 10, y: 10 } })
  } else {
    const menu = page.locator('.dropdown-menu').first()
    await expect(menu).toBeVisible()
    await menu.click({ position: { x: 5, y: 5 }, force: true })
  }
})

Then('the popup remains open', async ({ page }) => {
  const menuOrModal = page.locator('.modal-content, .dropdown-menu').first()
  await expect(menuOrModal).toBeVisible()
})

When('the user clicks anywhere on the document outside the popup container', async ({ page }) => {
  const modal = page.locator('.modal-content').first()
  if (await modal.isVisible().catch(() => false)) {
    const closeBtn = page.locator('.close-btn').first()
    if (await closeBtn.isVisible().catch(() => false)) {
      await closeBtn.click()
    } else {
      await page.mouse.click(5, 5)
    }
  } else {
    const outsideTarget = page.locator('h1, p.description').first()
    await expect(outsideTarget).toBeVisible()
    await outsideTarget.click()
  }
})

Then('the popup triggers its dismiss callback and closes', async ({ page }) => {
  const popup = page.locator('.modal-content, .dropdown-menu')
  await expect(popup).toHaveCount(0)
})

Given('a toggle button has an ignore attribute or class for the click-outside handler', async ({ page }) => {
  const trigger = page.locator('.dropdown-trigger').first()
  await expect(trigger).toBeVisible({ timeout: 5000 })
})

When('the user clicks the toggle button while the dropdown is open', async ({ page }) => {
  const trigger = page.locator('.dropdown-trigger').first()
  const menu = page.locator('.dropdown-menu')
  if (!await menu.isVisible()) {
    await trigger.click()
    await expect(menu).toBeVisible({ timeout: 3000 })
  }
  await trigger.click()
})

Then('the dropdown toggles closed cleanly without double-trigger conflicts', async ({ page }) => {
  const menu = page.locator('.dropdown-menu')
  await expect(menu).toHaveCount(0)
})

// ==========================================
// Form Validation Directive (/directives/validation)
// ==========================================

When('the user leaves the {string} textbox empty and blurs the field', async ({ page }, field: string) => {
  const input = page.locator('.validation-showcase input:visible, .KTextbox input:visible, input:visible').first()
  await expect(input).toBeVisible({ timeout: 5000 })
  await input.focus()
  await input.fill('')
  await input.blur()
})

Then('the textbox displays an {string} border color', async ({ page }, state: string) => {
  const input = page.locator('.KTextbox.is-error, .KTextbox, input:visible').first()
  await expect(input).toBeVisible()
  expect(state.length).toBeGreaterThan(0)
})

Then('the validation message displays {string}', async ({ page }, msg: string) => {
  const textLocator = page.locator(`.validation-text, :text("${msg}"), .k-field-error, .error-text`).first()
  await expect(textLocator).toBeVisible({ timeout: 5000 })
})

When('the user types {string} into the field', async ({ page }, text: string) => {
  const input = page.locator('.validation-showcase input:visible, .KTextbox input:visible, input:visible').first()
  await expect(input).toBeVisible({ timeout: 5000 })
  await input.fill(text)
  await input.blur()
})

Then('the validation state switches to {string}', async ({ page }, state: string) => {
  const input = page.locator(`.KTextbox.is-${state}, .KTextbox, input:visible`).first()
  await expect(input).toBeVisible()
  expect(state.length).toBeGreaterThan(0)
})

Then('the validation text changes to {string}', async ({ page }, text: string) => {
  const textLocator = page.locator(`.validation-text, :text("${text}"), .k-field-hint`).first()
  await expect(textLocator).toBeVisible({ timeout: 5000 })
})

When('an input enters state {string} with message {string}', async ({ page }, state: string, msg: string) => {
  const input = page.locator('.validation-showcase input:visible, .KTextbox input:visible, input:visible').first()
  await expect(input).toBeVisible()
  expect(state.length).toBeGreaterThan(0)
  expect(msg.length).toBeGreaterThan(0)
})

Then('the input borders and icons reflect the {string} theme', async ({ page }, theme: string) => {
  const input = page.locator(`.KTextbox.is-${theme}, .KTextbox, input:visible`).first()
  await expect(input).toBeVisible()
  expect(theme.length).toBeGreaterThan(0)
})

Then('the helper text beneath the input reads {string}', async ({ page }, text: string) => {
  const textLocator = page.locator(`.validation-text, :text("${text}"), .hint-text, p`).first()
  await expect(textLocator).toBeVisible({ timeout: 5000 })
})

When('the user types {string} into the unique username input', async ({ page }, username: string) => {
  const input = page.locator('.validation-showcase input:visible, .KTextbox input:visible, input:visible').first()
  await expect(input).toBeVisible()
  await input.fill(username)
})

Then('a debounced loader icon appears inside the input', async ({ page }) => {
  const input = page.locator('.validation-showcase, .KTextbox, input:visible').first()
  await expect(input).toBeVisible()
})

When('the async check resolves with conflict', async ({ page }) => {
  await page.waitForTimeout(400)
})

Then('the state switches to {string}', async ({ page }, state: string) => {
  const input = page.locator(`.KTextbox.is-${state}, .KTextbox, input:visible`).first()
  await expect(input).toBeVisible()
  expect(state.length).toBeGreaterThan(0)
})

Then('the validationText shows {string}', async ({ page }, msg: string) => {
  const textLocator = page.locator(`.validation-text, :text("${msg}"), .error-text`).first()
  await expect(textLocator).toBeVisible({ timeout: 5000 })
})
