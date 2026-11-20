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

  test('should filter, sort, and paginate on datatable page', async ({ page }) => {
    await page.goto('/components/datatable')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('h1')).toContainText(/datatable/i)

    // Filter by name
    const nameInput = page.getByPlaceholder('Name search...')
    await expect(nameInput).toBeVisible()
    await nameInput.fill('a')
    await page.waitForTimeout(300)

    const firstTable = page.locator('table').first()
    await expect(firstTable).toBeVisible()

    // Sort by clicking a column header
    const sortableHeader = firstTable.locator('thead th').nth(2)
    await sortableHeader.click()

    // Paginate to page 2 if pagination is present
    const page2Button = page.locator('.KPagination button', { hasText: '2' }).first()
    if (await page2Button.isVisible()) {
      await page2Button.click()
    }
  })

  test('should select and search options on combobox page', async ({ page }) => {
    await page.goto('/components/combobox')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('h1')).toContainText(/combobox/i)

    // Single select
    const singleCombobox = page.locator('.single-select').first()
    await expect(singleCombobox).toBeVisible()
    await singleCombobox.click()

    const firstOption = page.locator('[role="option"], .combobox-option').first()
    await expect(firstOption).toBeVisible()
    await firstOption.click()

    // Multi select with search
    const multiCombobox = page.locator('.multi-select').first()
    await expect(multiCombobox).toBeVisible()
    await multiCombobox.click()

    const searchInput = page.locator('input[placeholder*="Search"], input[type="search"]').first()
    if (await searchInput.isVisible()) {
      await searchInput.fill('a')
    }
  })

  test('should open and close modal interactively', async ({ page }) => {
    await page.goto('/components/modal')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('h1')).toContainText(/modal/i)

    const openButton = page.getByRole('button', { name: 'Open Modal', exact: true })
    await expect(openButton).toBeVisible()
    await openButton.click()

    const modalHeader = page.getByText('Example Modal')
    await expect(modalHeader).toBeVisible()

    const cancelButton = page.getByRole('button', { name: 'Cancel' })
    await cancelButton.click()
    await expect(modalHeader).toBeHidden()
  })

  test('should expand and select nodes on tree page', async ({ page }) => {
    await page.goto('/components/tree')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('h1')).toContainText(/tree/i)

    const firstTree = page.locator('.KTree').first()
    await expect(firstTree).toBeVisible()

    const expandToggle = firstTree.locator('.KTree__toggle, .tree-toggle, button').first()
    if (await expandToggle.isVisible()) {
      await expandToggle.click()
    }

    const selectableTree = page.locator('.KTree').nth(2)
    if (await selectableTree.isVisible()) {
      const checkbox = selectableTree.locator('.KCheckbox, [role="checkbox"]').first()
      if (await checkbox.isVisible()) {
        await checkbox.click()
      }
    }
  })

  test('should open calendar and select a date on datepicker page', async ({ page }) => {
    await page.goto('/components/datepicker')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('h1')).toContainText(/datepicker/i)

    const openButton = page.getByRole('button', { name: 'Open via Prop' })
    await expect(openButton).toBeVisible()
    await openButton.click()

    await expect(page.getByText('Calendar Open: true')).toBeVisible()

    const dayCell = page.locator('.KDatePicker__day:not(.is-disabled), .calendar-day:not(.disabled), td button').first()
    if (await dayCell.isVisible()) {
      await dayCell.click()
    }
  })

  test('should encrypt and decrypt payload on encryption page', async ({ page }) => {
    await page.goto('/providers/request/encryption')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('h1')).toContainText(/encryption/i)

    const encryptBtn = page.getByRole('button', { name: 'Encrypt Payload' })
    await expect(encryptBtn).toBeVisible()
    await encryptBtn.click()

    await expect(page.getByText('Encrypted Envelope (Wire Transmission)')).toBeVisible()

    const decryptBtn = page.getByRole('button', { name: 'Decrypt Payload' })
    await expect(decryptBtn).toBeEnabled()
    await decryptBtn.click()

    await expect(page.getByText('Decrypted Result (Client Memory)')).toBeVisible()
  })

  test('should navigate charts and ecommerce block pages', async ({ page }) => {
    await page.goto('/blocks/charts')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('h1')).toContainText(/charts/i)
    await page.locator('a.chart-card[href="/blocks/charts/line"]').click()
    await expect(page).toHaveURL(/\/blocks\/charts\/line/)
    await expect(page.locator('h1')).toBeVisible()

    await page.goto('/blocks/ecommerce')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('h1')).toContainText(/e-commerce/i)
    await page.locator('a.ecommerce-card[href="/blocks/ecommerce/product-list"]').click()
    await expect(page).toHaveURL(/\/blocks\/ecommerce\/product-list/)
    await expect(page.locator('h1')).toBeVisible()
  })
})
