import { createBdd } from 'playwright-bdd'
import { expect } from '@playwright/test'

const { Given, When, Then } = createBdd()

// Universal navigation
async function gotoAndHydrate(page: any, url: string) {
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.waitForFunction(
    () => Boolean((document.querySelector('#__nuxt') as any)?.__vue_app__),
    { timeout: 10000 }
  ).catch(() => {})
}

Given('the user navigates to {string}', async ({ page }, url: string) => {
  await gotoAndHydrate(page, url)
})

Given('the user navigates to the showcase root {string}', async ({ page }, url: string) => {
  await gotoAndHydrate(page, url)
})

When('the user navigates to the chart page {string}', async ({ page }, url: string) => {
  await gotoAndHydrate(page, url)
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
  const target = page.locator(`main button:has-text("${text}"):visible, main a:has-text("${text}"):visible, main [role="button"]:has-text("${text}"):visible, button:has-text("${text}"):visible`).first()
  await expect(target).toBeVisible({ timeout: 5000 })
  await target.click()
})

When('the user clicks the {string} button', async ({ page }, text: string) => {
  const target = page.locator(`button:has-text("${text}"), a:has-text("${text}"), [role="button"]:has-text("${text}")`).first()
  await expect(target).toBeVisible({ timeout: 5000 })
  await target.click()
})

When('the user clicks the {string} button in the controls panel', async ({ page }, text: string) => {
  const target = page.locator(`button:has-text("${text}")`).first()
  await expect(target).toBeVisible({ timeout: 5000 })
  await target.click()
})

When('the user clicks the {string} button in the hero banner', async ({ page }, text: string) => {
  const target = page.locator(`button:has-text("${text}"), a:has-text("${text}")`).first()
  await expect(target).toBeVisible({ timeout: 5000 })
  await target.click()
})

When('the user types {string} into {string}', async ({ page }, text: string, targetName: string) => {
  const input = page.locator(`input[placeholder*="${targetName}"]:visible, input[name*="${targetName}"]:visible, input:visible`).first()
  await expect(input).toBeVisible({ timeout: 5000 })
  await input.fill(text)
})

When('the user types {string} into the sample textbox', async ({ page }, text: string) => {
  const input = page.locator('.getting-started-page .form-preview .KTextbox input:visible').first()
  await expect(input).toBeVisible({ timeout: 5000 })
  await input.fill(text)
})

Then('the browser navigates to {string}', async ({ page }, path: string) => {
  await expect(page).toHaveURL(new RegExp(path))
})

Then('the reactive output updates to display {string}', async ({ page }, text: string) => {
  const output = page.locator('.getting-started-page .form-preview .reactive-output').first()
  await expect(output).toBeVisible({ timeout: 5000 })
  await expect(output).toContainText(text)
})

Then('clicking the {string} button clears the input value', async ({ page }, btnText: string) => {
  const btn = page.locator(`.getting-started-page .form-preview button:has-text("${btnText}")`).first()
  await expect(btn).toBeVisible({ timeout: 5000 })
  await btn.click()
  const input = page.locator('.getting-started-page .form-preview .KTextbox input:visible').first()
  await expect(input).toHaveValue('')
  const output = page.locator('.getting-started-page .form-preview .reactive-output').first()
  await expect(output).toContainText('(empty)')
})
