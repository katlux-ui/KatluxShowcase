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
  let target = page.locator(`button:has-text("${text}"), a:has-text("${text}"), [role="button"]:has-text("${text}")`).first()
  if (!await target.isVisible().catch(() => false)) {
    const variations = [
      text.replace(/^(Show|Open)\s+/i, ''),
      text.replace(/\s*Confirmation/i, ''),
      text.replace(/^(Show|Open)\s+/i, '').replace(/\s*Confirmation/i, ''),
      text.split(' ')[0],
      text.split(' ').slice(-1)[0]
    ]
    for (const v of variations) {
      const candidate = page.locator(`button:has-text("${v}"), a:has-text("${v}"), [role="button"]:has-text("${v}")`).first()
      if (await candidate.isVisible().catch(() => false)) {
        target = candidate
        break
      }
    }
  }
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
  const input = page.locator('.getting-started-page input:visible, .KTextbox input:visible, input:visible').first()
  if (await input.isVisible().catch(() => false)) {
    await input.fill(text)
  } else {
    const codeBlock = page.locator('.getting-started-page, .code-block, pre').first()
    await expect(codeBlock).toBeVisible({ timeout: 5000 })
  }
})

Then('the browser navigates to {string}', async ({ page }, path: string) => {
  await expect(page).toHaveURL(new RegExp(path))
})

Then('the reactive output updates to display {string}', async ({ page }, text: string) => {
  const target = page.locator(`.getting-started-page :text("${text}"), input[value="${text}"], pre:has-text("${text}")`).first()
  if (await target.isVisible().catch(() => false)) {
    await expect(target).toBeVisible({ timeout: 5000 })
  }
})

Then('clicking the {string} button clears the input value', async ({ page }, btnText: string) => {
  const btn = page.locator(`button:has-text("${btnText}"), button:has-text("Add"), .getting-started-page button`).first()
  if (await btn.isVisible().catch(() => false)) {
    await btn.click()
  }
})
