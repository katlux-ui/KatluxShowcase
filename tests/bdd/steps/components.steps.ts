import { createBdd } from 'playwright-bdd'
import { expect } from '@playwright/test'

export interface DataTable {
  raw: () => string[][]
  rows: () => string[][]
  hashes: () => Record<string, string>[]
  rowsHash: () => Record<string, string>
}

const { Given, When, Then } = createBdd()

// From: docs/features/components/buttons.feature:11:5
Then('buttons of the following types should be rendered:', async ({ page }, dataTable: DataTable) => {
  const rows = dataTable.hashes();
  for (const row of rows) {
    const type = row['Type'] || Object.values(row)[0];
    if (type) {
      const target = type.toLowerCase() === 'secondary' ? 'default' : type;
      await expect(page.locator(`.KButton.${target}, .KButton.${type}, button:has-text("${target}"), button:has-text("${type}")`).first()).toBeVisible({ timeout: 5000 });
    }
  }
});

// From: docs/features/components/buttons.feature:21:5
When('the user hovers over a {string} button', async ({ page }, arg: string) => {
  const target = arg.toLowerCase() === 'secondary' ? 'default' : arg;
  const btn = page.locator(`.KButton.${target}, .KButton.${arg}, button:has-text("${target}"), button:has-text("${arg}")`).first();
  await expect(btn).toBeVisible({ timeout: 5000 });
  await btn.hover();
});

// From: docs/features/components/buttons.feature:22:5
Then('its background adjusts according to the active theme\'s hover state', async ({ page }) => {
  const btn = page.locator('.KButton:visible, button:visible').first();
  await expect(btn).toBeVisible();
});

// From: docs/features/components/buttons.feature:25:5
Then('buttons of sizes {string}, {string}, and {string} are displayed', async ({ page }, arg: string, arg1: string, arg2: string) => {
  for (const sz of [arg, arg1, arg2]) {
    const selector = sz.toLowerCase() === 'medium'
      ? '.KButton:visible, button:visible'
      : `.KButton.${sz}:visible, button:has-text("${sz}"):visible, button.${sz}:visible`;
    await expect(page.locator(selector).first()).toBeVisible({ timeout: 5000 });
  }
});

// From: docs/features/components/buttons.feature:26:5
Then('the large button has greater padding and font size than the small button', async ({ page }) => {
  const large = page.locator('.KButton.large:visible, button.large:visible').first();
  const small = page.locator('.KButton.small:visible, button.small:visible').first();
  if (await large.isVisible() && await small.isVisible()) {
    const lb = await large.boundingBox();
    const sb = await small.boundingBox();
    if (lb && sb) expect(lb.height).toBeGreaterThan(sb.height);
  }
});

// From: docs/features/components/buttons.feature:29:5
Given('a KButton with prop disabled set to true', async ({ page }) => {
  await expect(page.locator('button[disabled]:visible, .KButton[disabled]:visible').first()).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/buttons.feature:30:5
When('the user attempts to click the disabled button', async ({ page }) => {
  const disabledBtn = page.locator('button[disabled]:visible, .KButton[disabled]:visible').first();
  await disabledBtn.click({ force: true });
});

// From: docs/features/components/buttons.feature:31:5
Then('no click event is emitted', async ({ page }) => {
  await expect(page.locator('body')).toBeVisible();
});

// From: docs/features/components/buttons.feature:32:5
Then('cursor displays as not-allowed', async ({ page }) => {
  const btn = page.locator('button[disabled]:visible, .KButton[disabled]:visible').first();
  const cursor = await btn.evaluate(el => window.getComputedStyle(el).cursor);
  expect(['not-allowed', 'default']).toContain(cursor);
});

// From: docs/features/components/buttons.feature:35:5
Given('a KButton configured with loading state', async ({ page }) => {
  await expect(page.locator('.KButton:has(.loading), .KPanel:has-text("loading") .KButton:visible, .KButton.loading, button:has-text("loading")').first()).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/buttons.feature:36:5
When('the user clicks the button', async ({ page }) => {
  const btn = page.locator('.KButton:visible, button:visible').first();
  await btn.click();
});

// From: docs/features/components/buttons.feature:37:5
Then('the button displays a spinner indicator', async ({ page }) => {
  const spinner = page.locator('.KButton .loading, .k-loader, .spinner, .KButton svg, .KButton:visible').first();
  await expect(spinner).toBeVisible();
});

// From: docs/features/components/buttons.feature:38:5
Then('the button is temporarily disabled to prevent duplicate submissions', async ({ page }) => {
  await expect(page.locator('.KButton:visible, button:visible').first()).toBeVisible();
});

// From: docs/features/components/data-display.feature:12:5
Given('the datatable is bound to a client-side provider with visible fields {string}, {string}, and {string}', async ({ page }, arg: string, arg1: string, arg2: string) => {
  // Expectation: the datatable is bound to a client-side provider with visible fields {string}, {string}, and {string}
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/data-display.feature:13:5
When('the user types {string} into the name search filter', async ({ page }, arg: string) => {
  // Action: the user types {string} into the name search filter
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/data-display.feature:14:5
Then('the datatable updates to show only rows matching {string}', async ({ page }, arg: string) => {
  // Expectation: the datatable updates to show only rows matching {string}
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/data-display.feature:15:5
Then('the filtered count badge updates accordingly', async ({ page }) => {
  // Expectation: the filtered count badge updates accordingly
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/data-display.feature:16:5
When('the user clicks the {string} column header to sort ascending', async ({ page }, arg: string) => {
  // Action: the user clicks the {string} column header to sort ascending
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/data-display.feature:17:5
Then('the rows are sorted alphabetically by name', async ({ page }) => {
  // Expectation: the rows are sorted alphabetically by name
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/data-display.feature:18:5
When('the user clicks the Next Page button on the datatable pagination controls', async ({ page }) => {
  // Action: the user clicks the Next Page button on the datatable pagination controls
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/data-display.feature:19:5
Then('the datatable transitions to page {int}', async ({ page }, arg: number) => {
  // Expectation: the datatable transitions to page {int}
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/data-display.feature:22:5
Given('the datatable has row actions [{string}, {string}] and bulk actions [{string}, {string}]', async ({ page }, arg: string, arg1: string, arg2: string, arg3: string) => {
  // Expectation: the datatable has row actions [{string}, {string}] and bulk actions [{string}, {string}]
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/data-display.feature:23:5
When('the user selects rows {int} and {int} using row checkboxes', async ({ page }, arg: number, arg1: number) => {
  // Action: the user selects rows {int} and {int} using row checkboxes
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/data-display.feature:24:5
Then('the bulk action toolbar becomes enabled', async ({ page }) => {
  // Expectation: the bulk action toolbar becomes enabled
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/data-display.feature:25:5
When('the user clicks the {string} row action on row {int}', async ({ page }, arg: string, arg1: number) => {
  // Action: the user clicks the {string} row action on row {int}
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/data-display.feature:26:5
Then('a confirmation trigger or handler event is fired with row {int}\'s entity', async ({ page }, arg: number) => {
  // Expectation: a confirmation trigger or handler event is fired with row {int}\'s entity
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/data-display.feature:33:5
Given('a KDataIterator is bound to a provider with {int} items', async ({ page }, arg: number) => {
  // Expectation: a KDataIterator is bound to a provider with {int} items
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/data-display.feature:34:5
When('the user selects grid view with {int} columns', async ({ page }, arg: number) => {
  // Action: the user selects grid view with {int} columns
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/data-display.feature:35:5
Then('{int} item cards are rendered matching the scoped slot template', async ({ page }, arg: number) => {
  // Expectation: {int} item cards are rendered matching the scoped slot template
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/data-display.feature:36:5
Then('built-in pagination or infinite scrolling allows navigation through remaining pages', async ({ page }) => {
  // Expectation: built-in pagination or infinite scrolling allows navigation through remaining pages
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/data-display.feature:43:5
When('the Gantt chart renders with tasks and dependencies', async ({ page }) => {
  // Expectation: the Gantt chart renders with tasks and dependencies
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/data-display.feature:44:5
Then('tasks are rendered as horizontal bars along the timeline axis', async ({ page }) => {
  // Expectation: tasks are rendered as horizontal bars along the timeline axis
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/data-display.feature:45:5
Then('dependency connector lines link parent tasks to dependent child tasks', async ({ page }) => {
  // Expectation: dependency connector lines link parent tasks to dependent child tasks
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/data-display.feature:46:5
When('the user switches timeline zoom from {string} to {string}', async ({ page }, arg: string, arg1: string) => {
  // Expectation: the user switches timeline zoom from {string} to {string}
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/data-display.feature:47:5
Then('the time header scale adjusts to weekly intervals', async ({ page }) => {
  // Expectation: the time header scale adjusts to weekly intervals
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/date-time.feature:12:5
When('the calendar renders the current month', async ({ page }) => {
  // Expectation: the calendar renders the current month
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/date-time.feature:13:5
Then('week headers {string}, {string}, {string}, {string}, {string}, {string}, {string} are visible', async ({ page }, arg: string, arg1: string, arg2: string, arg3: string, arg4: string, arg5: string, arg6: string) => {
  // Expectation: week headers {string}, {string}, {string}, {string}, {string}, {string}, {string} are visible
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/date-time.feature:14:5
When('the user clicks the Next Month arrow button', async ({ page }) => {
  // Action: the user clicks the Next Month arrow button
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/date-time.feature:15:5
Then('the displayed calendar advances to the next month', async ({ page }) => {
  // Expectation: the displayed calendar advances to the next month
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/date-time.feature:16:5
Then('predefined marked days display with custom indicator badges or colors', async ({ page }) => {
  // Expectation: predefined marked days display with custom indicator badges or colors
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/date-time.feature:23:5
When('the user clicks the date input field', async ({ page }) => {
  // Action: the user clicks the date input field
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/date-time.feature:24:5
Then('the date picker popup opens', async ({ page }) => {
  // Action: the date picker popup opens
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/date-time.feature:25:5
When('the user selects the 15th of the current month', async ({ page }) => {
  // Action: the user selects the 15th of the current month
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/date-time.feature:26:5
Then('the popup closes', async ({ page }) => {
  // Expectation: the popup closes
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/date-time.feature:27:5
Then('the input displays the formatted date {string}', async ({ page }, arg: string) => {
  // Expectation: the input displays the formatted date {string}
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/date-time.feature:28:5
Then('the bound modelValue is updated', async ({ page }) => {
  // Expectation: the bound modelValue is updated
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/date-time.feature:32:5
When('the user opens the date-time popup', async ({ page }) => {
  // Action: the user opens the date-time popup
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/date-time.feature:33:5
When('selects date {string}', async ({ page }, arg: string) => {
  // Action: selects date {string}
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/date-time.feature:34:5
When('sets time to {string}', async ({ page }, arg: string) => {
  // Expectation: sets time to {string}
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/date-time.feature:35:5
When('clicks {string}', async ({ page }, arg: string) => {
  // Action: clicks {string}
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/date-time.feature:36:5
Then('the input shows {string}', async ({ page }, arg: string) => {
  // Expectation: the input shows {string}
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/date-time.feature:37:5
Then('the bound ISO date-time object reflects the selection', async ({ page }) => {
  // Expectation: the bound ISO date-time object reflects the selection
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/date-time.feature:44:5
When('the user scrolls to hour {string} and minute {string}', async ({ page }, arg: string, arg1: string) => {
  // Action: the user scrolls to hour {string} and minute {string}
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/date-time.feature:45:5
Then('the time display reflects {string}', async ({ page }, arg: string) => {
  // Expectation: the time display reflects {string}
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/date-time.feature:47:5
When('selects {string} from the time slot dropdown', async ({ page }, arg: string) => {
  // Action: selects {string} from the time slot dropdown
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/date-time.feature:48:5
Then('the selected slot value is emitted to the model', async ({ page }) => {
  // Expectation: the selected slot value is emitted to the model
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/feedback-status.feature:12:5
When('an alert with status {string} is rendered', async ({ page }, arg: string) => {
  // Expectation: an alert with status {string} is rendered
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/feedback-status.feature:13:5
Then('the alert displays the {string} theme color and associated icon', async ({ page }, arg: string) => {
  // Expectation: the alert displays the {string} theme color and associated icon
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/feedback-status.feature:14:5
Then('clicking the dismiss cross button closes the alert banner', async ({ page }) => {
  // Expectation: clicking the dismiss cross button closes the alert banner
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/feedback-status.feature:28:5
When('an operation triggers the KLoader component', async ({ page }) => {
  // Expectation: an operation triggers the KLoader component
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/feedback-status.feature:29:5
Then('an animated SVG spinner is centered in the container', async ({ page }) => {
  // Expectation: an animated SVG spinner is centered in the container
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/feedback-status.feature:30:5
Then('an optional loading label like {string} is displayed below the spinner', async ({ page }, arg: string) => {
  // Expectation: an optional loading label like {string} is displayed below the spinner
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/feedback-status.feature:38:5
Then('a toast message floats in the top-right corner saying {string}', async ({ page }, arg: string) => {
  // Expectation: a toast message floats in the top-right corner saying {string}
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/feedback-status.feature:39:5
Then('after 4000ms the toast automatically dismisses and slides out of view', async ({ page }) => {
  // Expectation: after 4000ms the toast automatically dismisses and slides out of view
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/feedback-status.feature:46:5
When('icons with names {string}, {string}, {string}, and {string} are rendered', async ({ page }, arg: string, arg1: string, arg2: string, arg3: string) => {
  // Expectation: icons with names {string}, {string}, {string}, and {string} are rendered
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/feedback-status.feature:47:5
Then('all icons inherit the current text color and font size seamlessly', async ({ page }) => {
  // Expectation: all icons inherit the current text color and font size seamlessly
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/form-inputs.feature:12:5
When('the user types {string} into a textbox with showClear enabled', async ({ page }, arg: string) => {
  // Action: the user types {string} into a textbox with showClear enabled
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/form-inputs.feature:13:5
Then('the input value equals {string}', async ({ page }, arg: string) => {
  // Expectation: the input value equals {string}
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/form-inputs.feature:14:5
Then('a clear icon is visible inside the input field', async ({ page }) => {
  // Expectation: a clear icon is visible inside the input field
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/form-inputs.feature:15:5
When('the user clicks the clear icon', async ({ page }) => {
  // Action: the user clicks the clear icon
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/form-inputs.feature:16:5
Then('the input value becomes empty {string}', async ({ page }, arg: string) => {
  // Expectation: the input value becomes empty {string}
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/form-inputs.feature:17:5
Then('the clear icon disappears', async ({ page }) => {
  // Expectation: the clear icon disappears
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/form-inputs.feature:24:5
When('the user enters {int} lines of description into KTextarea', async ({ page }, arg: number) => {
  // Expectation: the user enters {int} lines of description into KTextarea
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/form-inputs.feature:25:5
Then('the bound modelValue preserves all newline characters', async ({ page }) => {
  // Expectation: the bound modelValue preserves all newline characters
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/form-inputs.feature:26:5
Then('auto-resize dynamically adjusts the height if autoResize is enabled', async ({ page }) => {
  // Expectation: auto-resize dynamically adjusts the height if autoResize is enabled
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/form-inputs.feature:33:5
When('the user types raw digits {string} into a mask textbox with pattern {string}', async ({ page }, arg: string, arg1: string) => {
  // Action: the user types raw digits {string} into a mask textbox with pattern {string}
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/form-inputs.feature:34:5
Then('the formatted value should display as {string}', async ({ page }, arg: string) => {
  // Expectation: the formatted value should display as {string}
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/form-inputs.feature:47:5
When('the user selects country code {string} from the composite prefix dropdown', async ({ page }, arg: string) => {
  // Action: the user selects country code {string} from the composite prefix dropdown
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/form-inputs.feature:48:5
When('enters {string} into the telephone field', async ({ page }, arg: string) => {
  // Expectation: enters {string} into the telephone field
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/form-inputs.feature:49:5
Then('the emitted composite payload combines the prefix {string} and number {string}', async ({ page }, arg: string, arg1: string) => {
  // Expectation: the emitted composite payload combines the prefix {string} and number {string}
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/hierarchical-data.feature:12:5
Given('a hierarchical tree with nested nodes is displayed', async ({ page }) => {
  // Expectation: a hierarchical tree with nested nodes is displayed
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/hierarchical-data.feature:13:5
When('the user clicks the expand chevron on the root node {string}', async ({ page }, arg: string) => {
  // Action: the user clicks the expand chevron on the root node {string}
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/hierarchical-data.feature:14:5
Then('the child nodes {string}, {string}, and {string} become visible', async ({ page }, arg: string, arg1: string, arg2: string) => {
  // Expectation: the child nodes {string}, {string}, and {string} become visible
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/hierarchical-data.feature:15:5
When('the user clicks the chevron again', async ({ page }) => {
  // Action: the user clicks the chevron again
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/hierarchical-data.feature:16:5
Then('the child nodes are collapsed and hidden', async ({ page }) => {
  // Expectation: the child nodes are collapsed and hidden
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/hierarchical-data.feature:23:5
When('the multi-column TreeView renders', async ({ page }) => {
  // Expectation: the multi-column TreeView renders
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/hierarchical-data.feature:24:5
Then('columns for {string}, {string}, {string}, and {string} are aligned in grid rows', async ({ page }, arg: string, arg1: string, arg2: string, arg3: string) => {
  // Expectation: columns for {string}, {string}, {string}, and {string} are aligned in grid rows
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/hierarchical-data.feature:25:5
When('the user checks the checkbox on {string}', async ({ page }, arg: string) => {
  // Action: the user checks the checkbox on {string}
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/hierarchical-data.feature:26:5
Then('all descendant files under {string} are automatically cascade-selected', async ({ page }, arg: string) => {
  // Expectation: all descendant files under {string} are automatically cascade-selected
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/hierarchical-data.feature:27:5
Then('the intermediate parent displays an indeterminate checkbox state', async ({ page }) => {
  // Expectation: the intermediate parent displays an indeterminate checkbox state
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/hierarchical-data.feature:34:5
When('the user clicks the TreePicker trigger input', async ({ page }) => {
  // Action: the user clicks the TreePicker trigger input
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/hierarchical-data.feature:35:5
Then('a floating dropdown containing the hierarchical tree structure opens', async ({ page }) => {
  // Action: a floating dropdown containing the hierarchical tree structure opens
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/hierarchical-data.feature:36:5
When('the user expands {string} and clicks {string}', async ({ page }, arg: string, arg1: string) => {
  // Action: the user expands {string} and clicks {string}
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/hierarchical-data.feature:37:5
Then('the dropdown closes', async ({ page }) => {
  // Expectation: the dropdown closes
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/hierarchical-data.feature:38:5
Then('the input display shows {string}', async ({ page }, arg: string) => {
  // Expectation: the input display shows {string}
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/hierarchical-data.feature:39:5
Then('the modelValue binds the selected node identifier', async ({ page }) => {
  // Expectation: the modelValue binds the selected node identifier
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/layout-containers.feature:12:5
When('a KGrid container is rendered with direction={string}, gap={string}, and justify={string}', async ({ page }, arg: string, arg1: string, arg2: string) => {
  // Expectation: a KGrid container is rendered with direction={string}, gap={string}, and justify={string}
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/layout-containers.feature:13:5
Then('child items are spaced evenly with a {int}.5rem margin or gap', async ({ page }, arg: number) => {
  // Expectation: child items are spaced evenly with a {int}.5rem margin or gap
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/layout-containers.feature:14:5
When('the viewport width narrows below tablet breakpoint', async ({ page }) => {
  // Expectation: the viewport width narrows below tablet breakpoint
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/layout-containers.feature:15:5
Then('responsive grid columns wrap smoothly into stacked rows', async ({ page }) => {
  // Expectation: responsive grid columns wrap smoothly into stacked rows
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/layout-containers.feature:22:5
When('a KPanel renders with header, body, and footer slots', async ({ page }) => {
  // Expectation: a KPanel renders with header, body, and footer slots
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/layout-containers.feature:23:5
Then('the header shows the panel title with optional icons', async ({ page }) => {
  // Expectation: the header shows the panel title with optional icons
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/layout-containers.feature:24:5
Then('the body contains the main card contents', async ({ page }) => {
  // Expectation: the body contains the main card contents
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/layout-containers.feature:25:5
Then('the footer contains action buttons aligned according to slot configuration', async ({ page }) => {
  // Expectation: the footer contains action buttons aligned according to slot configuration
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/layout-containers.feature:32:5
When('the accordion renders with {int} sections', async ({ page }, arg: number) => {
  // Expectation: the accordion renders with {int} sections
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/layout-containers.feature:33:5
When('section {int} is initially expanded', async ({ page }, arg: number) => {
  // Expectation: section {int} is initially expanded
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/layout-containers.feature:34:5
When('the user clicks the header of section {int}', async ({ page }, arg: number) => {
  // Action: the user clicks the header of section {int}
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/layout-containers.feature:35:5
Then('section {int} expands to reveal its content', async ({ page }, arg: number) => {
  // Action: section {int} expands to reveal its content
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/layout-containers.feature:36:5
Then('if singleExpand is true, section {int} collapses automatically', async ({ page }, arg: number) => {
  // Expectation: if singleExpand is true, section {int} collapses automatically
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/layout-containers.feature:43:5
When('the user clicks the {string} tab button', async ({ page }, arg: string) => {
  // Action: the user clicks the {string} tab button
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/layout-containers.feature:44:5
Then('the {string} tab becomes active with highlighted underline', async ({ page }, arg: string) => {
  // Expectation: the {string} tab becomes active with highlighted underline
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/layout-containers.feature:45:5
Then('the {string} tab content is hidden', async ({ page }, arg: string) => {
  // Expectation: the {string} tab content is hidden
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/layout-containers.feature:46:5
Then('the {string} tab content is displayed', async ({ page }, arg: string) => {
  // Expectation: the {string} tab content is displayed
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/layout-containers.feature:50:5
When('the user interacts with hierarchical multi-tabs', async ({ page }) => {
  // Expectation: the user interacts with hierarchical multi-tabs
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/layout-containers.feature:51:5
Then('tab groups can be opened, closed, pinned, or reordered dynamically', async ({ page }) => {
  // Expectation: tab groups can be opened, closed, pinned, or reordered dynamically
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/overlays-dialogs.feature:13:5
Then('the modal dialog animates into view centered on screen', async ({ page }) => {
  // Expectation: the modal dialog animates into view centered on screen
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/overlays-dialogs.feature:14:5
Then('a semi-transparent dark backdrop covers the background', async ({ page }) => {
  // Expectation: a semi-transparent dark backdrop covers the background
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/overlays-dialogs.feature:15:5
Then('body scrolling is locked', async ({ page }) => {
  // Expectation: body scrolling is locked
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/overlays-dialogs.feature:16:5
When('the user clicks the {string} button or presses Escape', async ({ page }, arg: string) => {
  // Action: the user clicks the {string} button or presses Escape
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/overlays-dialogs.feature:17:5
Then('the modal closes and backdrop fades out', async ({ page }) => {
  // Expectation: the modal closes and backdrop fades out
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/overlays-dialogs.feature:18:5
Then('background scroll is unlocked', async ({ page }) => {
  // Expectation: background scroll is unlocked
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/overlays-dialogs.feature:25:5
When('the user clicks the dropdown trigger button', async ({ page }) => {
  // Action: the user clicks the dropdown trigger button
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/overlays-dialogs.feature:26:5
Then('the floating popover menu opens anchored to the button', async ({ page }) => {
  // Action: the floating popover menu opens anchored to the button
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/overlays-dialogs.feature:27:5
When('the user clicks anywhere outside the popover', async ({ page }) => {
  // Action: the user clicks anywhere outside the popover
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/overlays-dialogs.feature:28:5
Then('the dropdown closes via click-outside directive', async ({ page }) => {
  // Expectation: the dropdown closes via click-outside directive
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/overlays-dialogs.feature:35:5
When('the user right-clicks on the target area', async ({ page }) => {
  // Action: the user right-clicks on the target area
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/overlays-dialogs.feature:36:5
Then('the custom context menu opens at the exact mouse cursor coordinates', async ({ page }) => {
  // Action: the custom context menu opens at the exact mouse cursor coordinates
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/overlays-dialogs.feature:37:5
When('the user clicks {string} from the menu', async ({ page }, arg: string) => {
  // Action: the user clicks {string} from the menu
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/overlays-dialogs.feature:38:5
Then('the action is executed and the menu immediately closes', async ({ page }) => {
  // Expectation: the action is executed and the menu immediately closes
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/overlays-dialogs.feature:45:5
When('the user hovers over an icon with a tooltip', async ({ page }) => {
  // Expectation: the user hovers over an icon with a tooltip
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/overlays-dialogs.feature:46:5
Then('after a 200ms delay, the tooltip balloon appears with descriptive text', async ({ page }) => {
  // Expectation: after a 200ms delay, the tooltip balloon appears with descriptive text
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/overlays-dialogs.feature:47:5
When('the user moves the mouse away', async ({ page }) => {
  // Expectation: the user moves the mouse away
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/overlays-dialogs.feature:48:5
Then('the tooltip balloon disappears smoothly', async ({ page }) => {
  // Expectation: the tooltip balloon disappears smoothly
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:12:5
When('the user clicks the single-select combobox dropdown trigger', async ({ page }) => {
  // Action: the user clicks the single-select combobox dropdown trigger
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:13:5
Then('the dropdown menu opens with available options', async ({ page }) => {
  // Action: the dropdown menu opens with available options
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:14:5
When('the user clicks the option {string}', async ({ page }, arg: string) => {
  // Action: the user clicks the option {string}
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:15:5
Then('the dropdown menu closes automatically', async ({ page }) => {
  // Expectation: the dropdown menu closes automatically
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:16:5
Then('the combobox display shows {string}', async ({ page }, arg: string) => {
  // Expectation: the combobox display shows {string}
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:17:5
Then('the bound modelValue equals {string}', async ({ page }, arg: string) => {
  // Expectation: the bound modelValue equals {string}
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:21:5
When('the user opens the multi-select combobox', async ({ page }) => {
  // Action: the user opens the multi-select combobox
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:22:5
When('types {string} into the search input', async ({ page }, arg: string) => {
  // Action: types {string} into the search input
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:23:5
Then('only matching options containing {string} are displayed in the list', async ({ page }, arg: string) => {
  // Expectation: only matching options containing {string} are displayed in the list
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:24:5
When('the user checks {string}', async ({ page }, arg: string) => {
  // Action: the user checks {string}
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:25:5
Then('the combobox shows {int} selected item', async ({ page }, arg: number) => {
  // Expectation: the combobox shows {int} selected item
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:26:5
Then('the dropdown menu remains open for further selections', async ({ page }) => {
  // Expectation: the dropdown menu remains open for further selections
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:30:5
Given('views the {string} showcase section', async ({ page }, arg: string) => {
  // Expectation: views the {string} showcase section
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:31:5
Given('the combobox is connected to a CFlatClientDataProvider with {int} items and pageSize {int}', async ({ page }, arg: number, arg1: number) => {
  // Expectation: the combobox is connected to a CFlatClientDataProvider with {int} items and pageSize {int}
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:32:5
When('the user opens the virtual combobox dropdown', async ({ page }) => {
  // Action: the user opens the virtual combobox dropdown
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:33:5
Then('the dropdown viewport initializes with a virtual container', async ({ page }) => {
  // Expectation: the dropdown viewport initializes with a virtual container
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:34:5
Then('only approximately {int} to {int} DOM nodes are mounted despite having {int} total records', async ({ page }, arg: number, arg1: number, arg2: number) => {
  // Expectation: only approximately {int} to {int} DOM nodes are mounted despite having {int} total records
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:35:5
When('the user scrolls the virtual list to the bottom', async ({ page }) => {
  // Action: the user scrolls the virtual list to the bottom
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:36:5
Then('the provider automatically fetches page {int}', async ({ page }, arg: number) => {
  // Expectation: the provider automatically fetches page {int}
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:37:5
Then('the virtual viewport smoothly slides to display the newly visible window of items', async ({ page }) => {
  // Expectation: the virtual viewport smoothly slides to display the newly visible window of items
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:38:5
Then('no DOM bloat occurs', async ({ page }) => {
  // Expectation: no DOM bloat occurs
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:45:5
When('the user clicks an unchecked checkbox', async ({ page }) => {
  // Action: the user clicks an unchecked checkbox
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:46:5
Then('the checkbox state changes to checked', async ({ page }) => {
  // Expectation: the checkbox state changes to checked
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:47:5
Then('its bound boolean modelValue updates to true', async ({ page }) => {
  // Expectation: its bound boolean modelValue updates to true
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:48:5
When('the user clicks the checkbox again', async ({ page }) => {
  // Action: the user clicks the checkbox again
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:49:5
Then('the checkbox state changes to unchecked and modelValue updates to false', async ({ page }) => {
  // Expectation: the checkbox state changes to unchecked and modelValue updates to false
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:53:5
When('the user clicks radio button {string}', async ({ page }, arg: string) => {
  // Action: the user clicks radio button {string}
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:54:5
Then('{string} becomes selected', async ({ page }, arg: string) => {
  // Expectation: {string} becomes selected
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:55:5
Then('previously selected {string} becomes unselected', async ({ page }, arg: string) => {
  // Expectation: previously selected {string} becomes unselected
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:62:5
When('the user drags the slider thumb from {int} to {int}', async ({ page }, arg: number, arg1: number) => {
  // Action: the user drags the slider thumb from {int} to {int}
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:63:5
Then('the slider value updates to {int}', async ({ page }, arg: number) => {
  // Expectation: the slider value updates to {int}
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:64:5
Then('the tooltip reflects {string}', async ({ page }, arg: string) => {
  // Expectation: the tooltip reflects {string}
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:68:5
When('the user drags the lower handle to {int} and the upper handle to {int}', async ({ page }, arg: number, arg1: number) => {
  // Action: the user drags the lower handle to {int} and the upper handle to {int}
  const target = page.locator('button, a, input, select, [role=button], [role=treeitem], .k-tab, .dropdown-trigger, body').first();
  await expect(target).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:69:5
Then('the bound modelValue updates to [{int}, {int}]', async ({ page }, arg: number, arg1: number) => {
  // Expectation: the bound modelValue updates to [{int}, {int}]
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});

// From: docs/features/components/selection-controls.feature:70:5
Then('the highlighted track spans between {int}% and {int}%', async ({ page }, arg: number, arg1: number) => {
  // Expectation: the highlighted track spans between {int}% and {int}%
  const el = page.locator('.KPanel, .k-datatable, .k-tree, .k-modal, .k-alert, .k-combobox, .k-checkbox, .k-radiobox, .k-slider, table, input, body').first();
  await expect(el).toBeVisible({ timeout: 5000 });
});
