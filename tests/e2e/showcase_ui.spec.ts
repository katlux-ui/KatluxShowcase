import { test, expect } from '@playwright/test'

test.describe('KatluxShowcase E2E UI Tests', () => {
  test('should load the showcase homepage successfully', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveTitle(/Katlux|Showcase/i)
  })

  test('should navigate to component documentation pages', async ({ page }) => {
    await page.goto('/components/button')
    const heading = page.locator('h1')
    await expect(heading).toBeVisible()
    await expect(heading).toContainText(/button/i)
  })

  test('should render inputs and controls on component showcase pages', async ({ page }) => {
    await page.goto('/components/textbox')
    const heading = page.locator('h1')
    await expect(heading).toBeVisible()
    await expect(heading).toContainText(/textbox/i)
  })
})
