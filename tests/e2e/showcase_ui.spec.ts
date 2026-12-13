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
    await page.waitForLoadState('networkidle')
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
    await page.waitForLoadState('networkidle')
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

  test('should filter, verify default sort order, and paginate on datatable page', async ({ page }) => {
    await page.goto('/components/datatable')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('h1')).toContainText(/datatable/i)

    const firstViewer = page.locator('.showcase-viewer').first()
    const firstTable = firstViewer.locator('table').first()
    await expect(firstTable).toBeVisible()
    const rows = firstTable.locator('tbody tr')
    await expect(rows.first()).toBeVisible()

    const countBadge = firstViewer.locator('span', { hasText: /Filtered:/ }).first()
    await expect(countBadge).toBeVisible()

    // Verify default ascending sort order on Name column
    const headers = await firstTable.locator('thead th').allInnerTexts()
    const nameHeaderIdx = headers.findIndex((h) => /name/i.test(h))
    expect(nameHeaderIdx).toBeGreaterThanOrEqual(0)
    const nameCells = firstTable.locator(`tbody tr td:nth-child(${nameHeaderIdx + 1})`)
    const initialNames = (await nameCells.allInnerTexts()).map((t) => t.trim())
    expect(initialNames.length).toBeGreaterThan(1)
    expect(initialNames).toEqual([...initialNames].sort((a, b) => a.localeCompare(b)))

    // Filter by name
    const nameInput = firstViewer.getByPlaceholder('Name search...')
    await expect(nameInput).toBeVisible()
    await nameInput.fill('a')

    await expect(rows.first()).toContainText(/a/i)
    const filteredCount = await rows.count()
    expect(filteredCount).toBeGreaterThan(0)
    for (let i = 0; i < filteredCount; i++) {
      await expect(rows.nth(i)).toContainText(/a/i)
    }

    // Clear filter so multiple pages exist, then paginate to page 2
    await nameInput.fill('')
    await expect.poll(async () => {
      return (await nameCells.allInnerTexts()).map((t) => t.trim())
    }).toEqual(initialNames)

    const page2Button = firstViewer.locator('[aria-label="Page 2"]').first()
    await expect(page2Button).toBeVisible()
    const page1FirstRow = await rows.first().innerText()

    await page2Button.click()
    await expect(page2Button).toHaveAttribute('aria-current', 'page')
    await expect(rows.first()).not.toHaveText(page1FirstRow)
  })

  test('should select and search options on combobox page', async ({ page }) => {
    await page.goto('/components/combobox')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('h1')).toContainText(/combobox/i)

    // Single select
    const singleCombobox = page.locator('.single-select').first()
    await expect(singleCombobox).toBeVisible()
    await singleCombobox.locator('[role="combobox"]').click()

    const appleOption = page.locator('.KCombobox__options-list-item[role="option"]:visible', { hasText: 'Apple' }).first()
    await expect(appleOption).toBeVisible()
    await appleOption.click()
    await expect(singleCombobox.locator('.KCombobox__selected-content')).toContainText('Apple')

    // Multi select with search
    const multiCombobox = page.locator('.multi-select').first()
    await expect(multiCombobox).toBeVisible()
    await multiCombobox.locator('[role="combobox"]').click()

    const searchInput = page.locator('.KCombobox__options-content:visible input[placeholder="Search..."]').first()
    await expect(searchInput).toBeVisible()
    await searchInput.fill('Ban')

    const filteredOptions = page.locator('.KCombobox__options-list-item[role="option"]:visible')
    await expect(filteredOptions).toHaveCount(1)
    await expect(filteredOptions.first()).toContainText('Banana')

    await filteredOptions.first().click()
    await expect(filteredOptions.first()).toHaveAttribute('aria-selected', 'true')
    await expect(multiCombobox.locator('.KCombobox__selected-content')).toContainText('Banana')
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

    const rootNode = firstTree.locator('[role="treeitem"]', { hasText: 'Root Folder' }).first()
    const expandToggle = rootNode.locator('.tree-toggle').first()
    await expect(expandToggle).toBeVisible()
    await expandToggle.click()

    await expect(rootNode).toHaveAttribute('aria-expanded', 'true')
    await expect(firstTree.locator('[role="treeitem"]', { hasText: 'Documents' }).first()).toBeVisible()
    await expect(firstTree.locator('[role="treeitem"]', { hasText: 'Images' }).first()).toBeVisible()

    const selectableTree = page.locator('.KTree').nth(2)
    await expect(selectableTree).toBeVisible()
    const selectableNode = selectableTree.locator('[role="treeitem"]', { hasText: 'Root Folder' }).first()
    const checkbox = selectableNode.locator('.KCheckbox').first()
    await expect(checkbox).toBeVisible()
    await checkbox.click()

    await expect(selectableNode).toHaveAttribute('aria-selected', 'true')
    await expect(checkbox).toHaveAttribute('aria-checked', 'true')
  })

  test('should open calendar and select a date on datepicker page', async ({ page }) => {
    await page.goto('/components/datepicker')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('h1')).toContainText(/datepicker/i)

    const openButton = page.getByRole('button', { name: 'Open via Prop' })
    await expect(openButton).toBeVisible()
    await openButton.click()

    await expect(page.getByText('Calendar Open: true')).toBeVisible()

    const dayCell = page.locator('.k-datepicker-dropdown-content:visible .KCalendar .day[data-day="15"]').first()
    await expect(dayCell).toBeVisible()
    await dayCell.click()

    await expect(page.getByText('Calendar Open: false')).toBeVisible()
    await expect(page.locator('p', { hasText: 'Selected Date:' }).first()).not.toHaveText(/^Selected Date:\s*$/)
    await expect(page.locator('.KDatePicker input').first()).toHaveValue(/^\d{2}-15-\d{4}$/)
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
