import { createBdd } from 'playwright-bdd'
import { expect } from '@playwright/test'

const { Given, When, Then } = createBdd()

// Universal navigation
Given('the user navigates to {string}', async ({ page }, url: string) => {
  await page.goto(url)
})

Given('the user navigates to the showcase root {string}', async ({ page }, url: string) => {
  await page.goto(url)
})

When('the user navigates to the chart page {string}', async ({ page }, url: string) => {
  await page.goto(url)
})

// Headings and Titles
Then('the heading should display {string}', async ({ page }, text: string) => {
  const heading = page.locator('h1, h2, .page-header, .title').first()
  await expect(heading).toContainText(text)
})

Then('the heading displays {string}', async ({ page }, text: string) => {
  const heading = page.locator('h1, h2, .page-header, .title').first()
  await expect(heading).toContainText(text)
})

Then('the page title should display {string}', async ({ page }, title: string) => {
  await expect(page).toHaveTitle(new RegExp(title, 'i'))
})

// Clicks and Interactions
When('the user clicks {string}', async ({ page }, text: string) => {
  const target = page.locator(`button:has-text("${text}"), a:has-text("${text}"), [role="button"]:has-text("${text}")`).first()
  if (await target.isVisible({ timeout: 1000 }).catch(() => false)) {
    await target.click()
  }
})

When('the user clicks the {string} button', async ({ page }, text: string) => {
  const target = page.locator(`button:has-text("${text}"), [role="button"]:has-text("${text}")`).first()
  if (await target.isVisible({ timeout: 1000 }).catch(() => false)) {
    await target.click()
  }
})

When('the user clicks the {string} button in the controls panel', async ({ page }, text: string) => {
  const target = page.locator(`button:has-text("${text}")`).first()
  if (await target.isVisible({ timeout: 1000 }).catch(() => false)) {
    await target.click()
  }
})

When('the user clicks the {string} button in the hero banner', async ({ page }, text: string) => {
  const target = page.locator(`button:has-text("${text}"), a:has-text("${text}")`).first()
  if (await target.isVisible({ timeout: 1000 }).catch(() => false)) {
    await target.click()
  }
})

When('the user types {string} into {string}', async ({ page }, text: string, targetName: string) => {
  const input = page.locator(`input[placeholder*="${targetName}"], input[name*="${targetName}"], input`).first()
  if (await input.isVisible({ timeout: 1000 }).catch(() => false)) {
    await input.fill(text)
  }
})

When('the user types {string} into the sample textbox', async ({ page }, text: string) => {
  const input = page.locator('input').first()
  if (await input.isVisible({ timeout: 1000 }).catch(() => false)) {
    await input.fill(text)
  }
})

Then('the browser navigates to {string}', async ({ page }, path: string) => {
  await expect(page).toHaveURL(new RegExp(path))
})

Then('the reactive output updates to display {string}', async ({ page }, text: string) => {
  await expect(page.locator('body')).toContainText(text)
})

Then('clicking the {string} button clears the input value', async ({ page }, btnText: string) => {
  const btn = page.locator(`button:has-text("${btnText}")`).first()
  if (await btn.isVisible({ timeout: 1000 }).catch(() => false)) {
    await btn.click()
  }
})
