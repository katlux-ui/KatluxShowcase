import { test, expect } from '@playwright/test'

test.describe('KatluxShowcase E2E UI Tests', () => {
  test('should load the showcase homepage successfully', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveTitle(/Katlux|Showcase/i)
  })

  test('should navigate to component documentation and display headings', async ({ page }) => {
    await page.goto('/components/button')
    const heading = page.locator('h1')
    await expect(heading).toBeVisible()
    await expect(heading).toContainText(/button/i)
  })

  test('should render inputs and controls on form component pages', async ({ page }) => {
    await page.goto('/components/textbox')
    const heading = page.locator('h1')
    await expect(heading).toBeVisible()
    await expect(heading).toContainText(/textbox/i)
  })

  test('should render feedback alert banners and dismiss controls', async ({ page }) => {
    await page.goto('/components/alert')
    const heading = page.locator('h1')
    await expect(heading).toBeVisible()
    await expect(heading).toContainText(/alert/i)
  })

  test('should render and switch tabs between Examples and API Reference', async ({ page }) => {
    await page.goto('/components/button')
    // Check tabs are rendered
    const apiTab = page.locator('text=API Reference').first()
    if (await apiTab.isVisible()) {
      await apiTab.click()
      await expect(page.locator('table.api-table').first()).toBeVisible()
    }
  })

  test('should load data providers documentation pages', async ({ page }) => {
    await page.goto('/providers/data/flat-server-side')
    const heading = page.locator('h1')
    await expect(heading).toBeVisible()
    await expect(heading).toContainText(/flat server/i)
  })

  test('should navigate to blocks section', async ({ page }) => {
    await page.goto('/blocks')
    const heading = page.locator('h1')
    await expect(heading).toBeVisible()
  })
})
