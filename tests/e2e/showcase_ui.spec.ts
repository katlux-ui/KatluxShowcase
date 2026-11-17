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

  test('should render inputs and controls on form component pages interactively', async ({ page }) => {
    await page.goto('/components/textbox')
    const heading = page.locator('h1')
    await expect(heading).toBeVisible()
    await expect(heading).toContainText(/textbox/i)

    const basicInput = page.getByPlaceholder('Type something...')
    await expect(basicInput).toBeVisible()
    await basicInput.fill('Katlux UI')
    await expect(page.locator('.values').first()).toContainText('Value: Katlux UI')
  })

  test('should render feedback alert banners and dismiss controls interactively', async ({ page }) => {
    await page.goto('/components/alert')
    const heading = page.locator('h1')
    await expect(heading).toBeVisible()
    await expect(heading).toContainText(/alert/i)

    const controlledAlert = page.locator('.KAlert', { hasText: 'Controlled Visibility' })
    await expect(controlledAlert).toBeVisible()
    await controlledAlert.locator('button').click()
    await expect(controlledAlert).toBeHidden()

    const restoreButton = page.getByRole('button', { name: 'Restore Alert' })
    await expect(restoreButton).toBeEnabled()
    await restoreButton.click()
    await expect(controlledAlert).toBeVisible()
  })

  test('should render and switch tabs between Examples and API Reference', async ({ page }) => {
    await page.goto('/components/button')
    const apiTab = page.getByRole('tab', { name: 'API Reference' }).or(page.locator('text=API Reference')).first()
    await expect(apiTab).toBeVisible()
    await apiTab.click()
    await expect(page.locator('table.api-table').first()).toBeVisible()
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
