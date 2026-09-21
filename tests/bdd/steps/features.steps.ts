import { createBdd } from 'playwright-bdd'

export interface DataTable {
  raw: () => string[][]
  rows: () => string[][]
  hashes: () => Record<string, string>[]
  rowsHash: () => Record<string, string>
}

const { Given, When, Then } = createBdd()


Then('an interactive SVG\\/Canvas {string} chart is rendered', async ({}, arg: string) => {
  // Step: Then an interactive SVG/Canvas "line" chart is rendered
  // From: docs/features/blocks/charts.feature:12:5
});

When('the user hovers over a data point or series segment', async ({}) => {
  // Step: When the user hovers over a data point or series segment
  // From: docs/features/blocks/charts.feature:13:5
});

Then('a tooltip displays the series label and numerical value', async ({}) => {
  // Step: Then a tooltip displays the series label and numerical value
  // From: docs/features/blocks/charts.feature:14:5
});

Then('the chart responds responsively when resizing the container', async ({}) => {
  // Step: And the chart responds responsively when resizing the container
  // From: docs/features/blocks/charts.feature:15:5
});

When('the user selects the date range filter {string}', async ({}, arg: string) => {
  // Step: When the user selects the date range filter "Last 30 Days"
  // From: docs/features/blocks/charts.feature:28:5
});

Then('the line chart updates its X-axis scale and plots {int} data points', async ({}, arg: number) => {
  // Step: Then the line chart updates its X-axis scale and plots 30 data points
  // From: docs/features/blocks/charts.feature:29:5
});

Then('smooth transition animations interpolate the curve', async ({}) => {
  // Step: And smooth transition animations interpolate the curve
  // From: docs/features/blocks/charts.feature:30:5
});

Given('the user is viewing an interactive chart with {string} enabled \\(default true)', async ({}, arg: string) => {
  // Step: Given the user is viewing an interactive chart with "wheelNavigation" enabled (default true)
  // From: docs/features/blocks/charts.feature:33:5
});

When('the user scrolls the mouse wheel over the chart without holding any modifier keys', async ({}) => {
  // Step: When the user scrolls the mouse wheel over the chart without holding any modifier keys
  // From: docs/features/blocks/charts.feature:34:5
});

Then('the browser page scrolls normally without being blocked', async ({}) => {
  // Step: Then the browser page scrolls normally without being blocked
  // From: docs/features/blocks/charts.feature:35:5
});

When('the user holds the {string} key and scrolls the mouse wheel up', async ({}, arg: string) => {
  // Step: When the user holds the "Ctrl" key and scrolls the mouse wheel up
  // From: docs/features/blocks/charts.feature:36:5
});

Then('the chart zooms in smoothly around the cursor anchor position', async ({}) => {
  // Step: Then the chart zooms in smoothly around the cursor anchor position
  // From: docs/features/blocks/charts.feature:37:5
});

When('the user holds the {string} key and scrolls the mouse wheel down', async ({}, arg: string) => {
  // Step: When the user holds the "Ctrl" key and scrolls the mouse wheel down
  // From: docs/features/blocks/charts.feature:38:5
});

Then('the chart zooms out smoothly', async ({}) => {
  // Step: Then the chart zooms out smoothly
  // From: docs/features/blocks/charts.feature:39:5
});

When('the user holds the {string} key and scrolls the mouse wheel', async ({}, arg: string) => {
  // Step: When the user holds the "Shift" key and scrolls the mouse wheel
  // From: docs/features/blocks/charts.feature:40:5
});

Then('the chart pans backward or forward across the data axis', async ({}) => {
  // Step: Then the chart pans backward or forward across the data axis
  // From: docs/features/blocks/charts.feature:41:5
});

When('the chart is configured with {string}', async ({}, arg: string) => {
  // Step: When the chart is configured with ":wheelNavigation='false'"
  // From: docs/features/blocks/charts.feature:42:5
});

Then('mouse wheel scrolling over the chart never zooms or pans, preserving standard page scrolling', async ({}) => {
  // Step: Then mouse wheel scrolling over the chart never zooms or pans, preserving standard page scrolling
  // From: docs/features/blocks/charts.feature:43:5
});

Given('the product list renders {int} merchandise items', async ({}, arg: number) => {
  // Step: Given the product list renders 6 merchandise items
  // From: docs/features/blocks/ecommerce.feature:11:5
});

Then('the items transition from a multi-column card grid to a single-column horizontal list', async ({}) => {
  // Step: Then the items transition from a multi-column card grid to a single-column horizontal list
  // From: docs/features/blocks/ecommerce.feature:13:5
});

Then('the items revert back to a {int}-column responsive card layout', async ({}, arg: number) => {
  // Step: Then the items revert back to a 3-column responsive card layout
  // From: docs/features/blocks/ecommerce.feature:15:5
});

When('the user inspects the {string} showcase section', async ({}, arg: string) => {
  // Step: When the user inspects the "Custom Item Template (Slot)" showcase section
  // From: docs/features/blocks/ecommerce.feature:18:5
});

Then('each product item renders a custom card with {string} badge, formatted USD price, and a green {string} button', async ({}, arg: string, arg1: string) => {
  // Step: Then each product item renders a custom card with "New" badge, formatted USD price, and a green "Buy Now" button
  // From: docs/features/blocks/ecommerce.feature:19:5
});

When('the user clicks {string} on the item {string}', async ({}, arg: string, arg1: string) => {
  // Step: When the user clicks "Buy Now" on the item "Smart Noise-Canceling Headphones"
  // From: docs/features/blocks/ecommerce.feature:22:5
});

Then('a notification confirmation or toast is triggered indicating item added to cart', async ({}) => {
  // Step: Then a notification confirmation or toast is triggered indicating item added to cart
  // From: docs/features/blocks/ecommerce.feature:23:5
});

Then('buttons of the following types should be rendered:', async ({}, dataTable: DataTable) => {
  // Step: Then buttons of the following types should be rendered:
  // From: docs/features/components/buttons.feature:11:5
});

When('the user hovers over a {string} button', async ({}, arg: string) => {
  // Step: When the user hovers over a "primary" button
  // From: docs/features/components/buttons.feature:21:5
});

Then('its background adjusts according to the active theme\'s hover state', async ({}) => {
  // Step: Then its background adjusts according to the active theme's hover state
  // From: docs/features/components/buttons.feature:22:5
});

Then('buttons of sizes {string}, {string}, and {string} are displayed', async ({}, arg: string, arg1: string, arg2: string) => {
  // Step: Then buttons of sizes "small", "medium", and "large" are displayed
  // From: docs/features/components/buttons.feature:25:5
});

Then('the large button has greater padding and font size than the small button', async ({}) => {
  // Step: And the large button has greater padding and font size than the small button
  // From: docs/features/components/buttons.feature:26:5
});

Given('a KButton with prop disabled set to true', async ({}) => {
  // Step: Given a KButton with prop disabled set to true
  // From: docs/features/components/buttons.feature:29:5
});

When('the user attempts to click the disabled button', async ({}) => {
  // Step: When the user attempts to click the disabled button
  // From: docs/features/components/buttons.feature:30:5
});

Then('no click event is emitted', async ({}) => {
  // Step: Then no click event is emitted
  // From: docs/features/components/buttons.feature:31:5
});

Then('cursor displays as not-allowed', async ({}) => {
  // Step: And cursor displays as not-allowed
  // From: docs/features/components/buttons.feature:32:5
});

Given('a KButton configured with loading state', async ({}) => {
  // Step: Given a KButton configured with loading state
  // From: docs/features/components/buttons.feature:35:5
});

When('the user clicks the button', async ({}) => {
  // Step: When the user clicks the button
  // From: docs/features/components/buttons.feature:36:5
});

Then('the button displays a spinner indicator', async ({}) => {
  // Step: Then the button displays a spinner indicator
  // From: docs/features/components/buttons.feature:37:5
});

Then('the button is temporarily disabled to prevent duplicate submissions', async ({}) => {
  // Step: And the button is temporarily disabled to prevent duplicate submissions
  // From: docs/features/components/buttons.feature:38:5
});

Given('the datatable is bound to a client-side provider with visible fields {string}, {string}, and {string}', async ({}, arg: string, arg1: string, arg2: string) => {
  // Step: And the datatable is bound to a client-side provider with visible fields "id", "name", and "email"
  // From: docs/features/components/data-display.feature:12:5
});

When('the user types {string} into the name search filter', async ({}, arg: string) => {
  // Step: When the user types "Alice" into the name search filter
  // From: docs/features/components/data-display.feature:13:5
});

Then('the datatable updates to show only rows matching {string}', async ({}, arg: string) => {
  // Step: Then the datatable updates to show only rows matching "Alice"
  // From: docs/features/components/data-display.feature:14:5
});

Then('the filtered count badge updates accordingly', async ({}) => {
  // Step: And the filtered count badge updates accordingly
  // From: docs/features/components/data-display.feature:15:5
});

When('the user clicks the {string} column header to sort ascending', async ({}, arg: string) => {
  // Step: When the user clicks the "name" column header to sort ascending
  // From: docs/features/components/data-display.feature:16:5
});

Then('the rows are sorted alphabetically by name', async ({}) => {
  // Step: Then the rows are sorted alphabetically by name
  // From: docs/features/components/data-display.feature:17:5
});

When('the user clicks the Next Page button on the datatable pagination controls', async ({}) => {
  // Step: When the user clicks the Next Page button on the datatable pagination controls
  // From: docs/features/components/data-display.feature:18:5
});

Then('the datatable transitions to page {int}', async ({}, arg: number) => {
  // Step: Then the datatable transitions to page 2
  // From: docs/features/components/data-display.feature:19:5
});

Given('the datatable has row actions [{string}, {string}] and bulk actions [{string}, {string}]', async ({}, arg: string, arg1: string, arg2: string, arg3: string) => {
  // Step: Given the datatable has row actions ["Edit", "Delete"] and bulk actions ["Export", "Delete Selected"]
  // From: docs/features/components/data-display.feature:22:5
});

When('the user selects rows {int} and {int} using row checkboxes', async ({}, arg: number, arg1: number) => {
  // Step: When the user selects rows 1 and 2 using row checkboxes
  // From: docs/features/components/data-display.feature:23:5
});

Then('the bulk action toolbar becomes enabled', async ({}) => {
  // Step: Then the bulk action toolbar becomes enabled
  // From: docs/features/components/data-display.feature:24:5
});

When('the user clicks the {string} row action on row {int}', async ({}, arg: string, arg1: number) => {
  // Step: When the user clicks the "Delete" row action on row 1
  // From: docs/features/components/data-display.feature:25:5
});

Then('a confirmation trigger or handler event is fired with row {int}\'s entity', async ({}, arg: number) => {
  // Step: Then a confirmation trigger or handler event is fired with row 1's entity
  // From: docs/features/components/data-display.feature:26:5
});

Given('a KDataIterator is bound to a provider with {int} items', async ({}, arg: number) => {
  // Step: And a KDataIterator is bound to a provider with 12 items
  // From: docs/features/components/data-display.feature:33:5
});

When('the user selects grid view with {int} columns', async ({}, arg: number) => {
  // Step: When the user selects grid view with 3 columns
  // From: docs/features/components/data-display.feature:34:5
});

Then('{int} item cards are rendered matching the scoped slot template', async ({}, arg: number) => {
  // Step: Then 12 item cards are rendered matching the scoped slot template
  // From: docs/features/components/data-display.feature:35:5
});

Then('built-in pagination or infinite scrolling allows navigation through remaining pages', async ({}) => {
  // Step: And built-in pagination or infinite scrolling allows navigation through remaining pages
  // From: docs/features/components/data-display.feature:36:5
});

When('the Gantt chart renders with tasks and dependencies', async ({}) => {
  // Step: When the Gantt chart renders with tasks and dependencies
  // From: docs/features/components/data-display.feature:43:5
});

Then('tasks are rendered as horizontal bars along the timeline axis', async ({}) => {
  // Step: Then tasks are rendered as horizontal bars along the timeline axis
  // From: docs/features/components/data-display.feature:44:5
});

Then('dependency connector lines link parent tasks to dependent child tasks', async ({}) => {
  // Step: And dependency connector lines link parent tasks to dependent child tasks
  // From: docs/features/components/data-display.feature:45:5
});

When('the user switches timeline zoom from {string} to {string}', async ({}, arg: string, arg1: string) => {
  // Step: When the user switches timeline zoom from "Days" to "Weeks"
  // From: docs/features/components/data-display.feature:46:5
});

Then('the time header scale adjusts to weekly intervals', async ({}) => {
  // Step: Then the time header scale adjusts to weekly intervals
  // From: docs/features/components/data-display.feature:47:5
});

When('the calendar renders the current month', async ({}) => {
  // Step: When the calendar renders the current month
  // From: docs/features/components/date-time.feature:12:5
});

Then('week headers {string}, {string}, {string}, {string}, {string}, {string}, {string} are visible', async ({}, arg: string, arg1: string, arg2: string, arg3: string, arg4: string, arg5: string, arg6: string) => {
  // Step: Then week headers "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun" are visible
  // From: docs/features/components/date-time.feature:13:5
});

When('the user clicks the Next Month arrow button', async ({}) => {
  // Step: When the user clicks the Next Month arrow button
  // From: docs/features/components/date-time.feature:14:5
});

Then('the displayed calendar advances to the next month', async ({}) => {
  // Step: Then the displayed calendar advances to the next month
  // From: docs/features/components/date-time.feature:15:5
});

Then('predefined marked days display with custom indicator badges or colors', async ({}) => {
  // Step: And predefined marked days display with custom indicator badges or colors
  // From: docs/features/components/date-time.feature:16:5
});

When('the user clicks the date input field', async ({}) => {
  // Step: When the user clicks the date input field
  // From: docs/features/components/date-time.feature:23:5
});

Then('the date picker popup opens', async ({}) => {
  // Step: Then the date picker popup opens
  // From: docs/features/components/date-time.feature:24:5
});

When('the user selects the 15th of the current month', async ({}) => {
  // Step: When the user selects the 15th of the current month
  // From: docs/features/components/date-time.feature:25:5
});

Then('the popup closes', async ({}) => {
  // Step: Then the popup closes
  // From: docs/features/components/date-time.feature:26:5
});

Then('the input displays the formatted date {string}', async ({}, arg: string) => {
  // Step: And the input displays the formatted date "YYYY-MM-15"
  // From: docs/features/components/date-time.feature:27:5
});

Then('the bound modelValue is updated', async ({}) => {
  // Step: And the bound modelValue is updated
  // From: docs/features/components/date-time.feature:28:5
});

When('the user opens the date-time popup', async ({}) => {
  // Step: When the user opens the date-time popup
  // From: docs/features/components/date-time.feature:32:5
});

When('selects date {string}', async ({}, arg: string) => {
  // Step: And selects date "2026-10-15"
  // From: docs/features/components/date-time.feature:33:5
});

When('sets time to {string}', async ({}, arg: string) => {
  // Step: And sets time to "14:30"
  // From: docs/features/components/date-time.feature:34:5
});

When('clicks {string}', async ({}, arg: string) => {
  // Step: And clicks "Confirm"
  // From: docs/features/components/date-time.feature:35:5
});

Then('the input shows {string}', async ({}, arg: string) => {
  // Step: Then the input shows "2026-10-15 14:30"
  // From: docs/features/components/date-time.feature:36:5
});

Then('the bound ISO date-time object reflects the selection', async ({}) => {
  // Step: And the bound ISO date-time object reflects the selection
  // From: docs/features/components/date-time.feature:37:5
});

When('the user scrolls to hour {string} and minute {string}', async ({}, arg: string, arg1: string) => {
  // Step: When the user scrolls to hour "09" and minute "45"
  // From: docs/features/components/date-time.feature:44:5
});

Then('the time display reflects {string}', async ({}, arg: string) => {
  // Step: Then the time display reflects "09:45"
  // From: docs/features/components/date-time.feature:45:5
});

When('selects {string} from the time slot dropdown', async ({}, arg: string) => {
  // Step: And selects "10:00 - 11:00" from the time slot dropdown
  // From: docs/features/components/date-time.feature:47:5
});

Then('the selected slot value is emitted to the model', async ({}) => {
  // Step: Then the selected slot value is emitted to the model
  // From: docs/features/components/date-time.feature:48:5
});

When('an alert with status {string} is rendered', async ({}, arg: string) => {
  // Step: When an alert with status "info" is rendered
  // From: docs/features/components/feedback-status.feature:12:5
});

Then('the alert displays the {string} theme color and associated icon', async ({}, arg: string) => {
  // Step: Then the alert displays the "info" theme color and associated icon
  // From: docs/features/components/feedback-status.feature:13:5
});

Then('clicking the dismiss cross button closes the alert banner', async ({}) => {
  // Step: And clicking the dismiss cross button closes the alert banner
  // From: docs/features/components/feedback-status.feature:14:5
});

When('an operation triggers the KLoader component', async ({}) => {
  // Step: When an operation triggers the KLoader component
  // From: docs/features/components/feedback-status.feature:28:5
});

Then('an animated SVG spinner is centered in the container', async ({}) => {
  // Step: Then an animated SVG spinner is centered in the container
  // From: docs/features/components/feedback-status.feature:29:5
});

Then('an optional loading label like {string} is displayed below the spinner', async ({}, arg: string) => {
  // Step: And an optional loading label like "Fetching records..." is displayed below the spinner
  // From: docs/features/components/feedback-status.feature:30:5
});

Then('a toast message floats in the top-right corner saying {string}', async ({}, arg: string) => {
  // Step: Then a toast message floats in the top-right corner saying "Changes saved successfully"
  // From: docs/features/components/feedback-status.feature:38:5
});

Then('after 4000ms the toast automatically dismisses and slides out of view', async ({}) => {
  // Step: And after 4000ms the toast automatically dismisses and slides out of view
  // From: docs/features/components/feedback-status.feature:39:5
});

When('icons with names {string}, {string}, {string}, and {string} are rendered', async ({}, arg: string, arg1: string, arg2: string, arg3: string) => {
  // Step: When icons with names "check", "close", "search", and "chevron-down" are rendered
  // From: docs/features/components/feedback-status.feature:46:5
});

Then('all icons inherit the current text color and font size seamlessly', async ({}) => {
  // Step: Then all icons inherit the current text color and font size seamlessly
  // From: docs/features/components/feedback-status.feature:47:5
});

When('the user types {string} into a textbox with showClear enabled', async ({}, arg: string) => {
  // Step: When the user types "Katlux Enterprise" into a textbox with showClear enabled
  // From: docs/features/components/form-inputs.feature:12:5
});

Then('the input value equals {string}', async ({}, arg: string) => {
  // Step: Then the input value equals "Katlux Enterprise"
  // From: docs/features/components/form-inputs.feature:13:5
});

Then('a clear icon is visible inside the input field', async ({}) => {
  // Step: And a clear icon is visible inside the input field
  // From: docs/features/components/form-inputs.feature:14:5
});

When('the user clicks the clear icon', async ({}) => {
  // Step: When the user clicks the clear icon
  // From: docs/features/components/form-inputs.feature:15:5
});

Then('the input value becomes empty {string}', async ({}, arg: string) => {
  // Step: Then the input value becomes empty ""
  // From: docs/features/components/form-inputs.feature:16:5
});

Then('the clear icon disappears', async ({}) => {
  // Step: And the clear icon disappears
  // From: docs/features/components/form-inputs.feature:17:5
});

When('the user enters {int} lines of description into KTextarea', async ({}, arg: number) => {
  // Step: When the user enters 4 lines of description into KTextarea
  // From: docs/features/components/form-inputs.feature:24:5
});

Then('the bound modelValue preserves all newline characters', async ({}) => {
  // Step: Then the bound modelValue preserves all newline characters
  // From: docs/features/components/form-inputs.feature:25:5
});

Then('auto-resize dynamically adjusts the height if autoResize is enabled', async ({}) => {
  // Step: And auto-resize dynamically adjusts the height if autoResize is enabled
  // From: docs/features/components/form-inputs.feature:26:5
});

When('the user types raw digits {string} into a mask textbox with pattern {string}', async ({}, arg: string, arg1: string) => {
  // Step: When the user types raw digits "5551234567" into a mask textbox with pattern "(###) ###-####"
  // From: docs/features/components/form-inputs.feature:33:5
});

Then('the formatted value should display as {string}', async ({}, arg: string) => {
  // Step: Then the formatted value should display as "(555) 123-4567"
  // From: docs/features/components/form-inputs.feature:34:5
});

When('the user selects country code {string} from the composite prefix dropdown', async ({}, arg: string) => {
  // Step: When the user selects country code "+90" from the composite prefix dropdown
  // From: docs/features/components/form-inputs.feature:47:5
});

When('enters {string} into the telephone field', async ({}, arg: string) => {
  // Step: And enters "5551112233" into the telephone field
  // From: docs/features/components/form-inputs.feature:48:5
});

Then('the emitted composite payload combines the prefix {string} and number {string}', async ({}, arg: string, arg1: string) => {
  // Step: Then the emitted composite payload combines the prefix "+90" and number "5551112233"
  // From: docs/features/components/form-inputs.feature:49:5
});

Given('a hierarchical tree with nested nodes is displayed', async ({}) => {
  // Step: And a hierarchical tree with nested nodes is displayed
  // From: docs/features/components/hierarchical-data.feature:12:5
});

When('the user clicks the expand chevron on the root node {string}', async ({}, arg: string) => {
  // Step: When the user clicks the expand chevron on the root node "Documents"
  // From: docs/features/components/hierarchical-data.feature:13:5
});

Then('the child nodes {string}, {string}, and {string} become visible', async ({}, arg: string, arg1: string, arg2: string) => {
  // Step: Then the child nodes "Work", "Personal", and "Archive" become visible
  // From: docs/features/components/hierarchical-data.feature:14:5
});

When('the user clicks the chevron again', async ({}) => {
  // Step: When the user clicks the chevron again
  // From: docs/features/components/hierarchical-data.feature:15:5
});

Then('the child nodes are collapsed and hidden', async ({}) => {
  // Step: Then the child nodes are collapsed and hidden
  // From: docs/features/components/hierarchical-data.feature:16:5
});

When('the multi-column TreeView renders', async ({}) => {
  // Step: When the multi-column TreeView renders
  // From: docs/features/components/hierarchical-data.feature:23:5
});

Then('columns for {string}, {string}, {string}, and {string} are aligned in grid rows', async ({}, arg: string, arg1: string, arg2: string, arg3: string) => {
  // Step: Then columns for "Name", "Size", "Type", and "Modified Date" are aligned in grid rows
  // From: docs/features/components/hierarchical-data.feature:24:5
});

When('the user checks the checkbox on {string}', async ({}, arg: string) => {
  // Step: When the user checks the checkbox on "Project Folder"
  // From: docs/features/components/hierarchical-data.feature:25:5
});

Then('all descendant files under {string} are automatically cascade-selected', async ({}, arg: string) => {
  // Step: Then all descendant files under "Project Folder" are automatically cascade-selected
  // From: docs/features/components/hierarchical-data.feature:26:5
});

Then('the intermediate parent displays an indeterminate checkbox state', async ({}) => {
  // Step: And the intermediate parent displays an indeterminate checkbox state
  // From: docs/features/components/hierarchical-data.feature:27:5
});

When('the user clicks the TreePicker trigger input', async ({}) => {
  // Step: When the user clicks the TreePicker trigger input
  // From: docs/features/components/hierarchical-data.feature:34:5
});

Then('a floating dropdown containing the hierarchical tree structure opens', async ({}) => {
  // Step: Then a floating dropdown containing the hierarchical tree structure opens
  // From: docs/features/components/hierarchical-data.feature:35:5
});

When('the user expands {string} and clicks {string}', async ({}, arg: string, arg1: string) => {
  // Step: When the user expands "Engineering" and clicks "Frontend Team"
  // From: docs/features/components/hierarchical-data.feature:36:5
});

Then('the dropdown closes', async ({}) => {
  // Step: Then the dropdown closes
  // From: docs/features/components/hierarchical-data.feature:37:5
});

Then('the input display shows {string}', async ({}, arg: string) => {
  // Step: And the input display shows "Frontend Team"
  // From: docs/features/components/hierarchical-data.feature:38:5
});

Then('the modelValue binds the selected node identifier', async ({}) => {
  // Step: And the modelValue binds the selected node identifier
  // From: docs/features/components/hierarchical-data.feature:39:5
});

When('a KGrid container is rendered with direction={string}, gap={string}, and justify={string}', async ({}, arg: string, arg1: string, arg2: string) => {
  // Step: When a KGrid container is rendered with direction="row", gap="1.5rem", and justify="space-between"
  // From: docs/features/components/layout-containers.feature:12:5
});

Then('child items are spaced evenly with a {int}.5rem margin or gap', async ({}, arg: number) => {
  // Step: Then child items are spaced evenly with a 1.5rem margin or gap
  // From: docs/features/components/layout-containers.feature:13:5
});

When('the viewport width narrows below tablet breakpoint', async ({}) => {
  // Step: When the viewport width narrows below tablet breakpoint
  // From: docs/features/components/layout-containers.feature:14:5
});

Then('responsive grid columns wrap smoothly into stacked rows', async ({}) => {
  // Step: Then responsive grid columns wrap smoothly into stacked rows
  // From: docs/features/components/layout-containers.feature:15:5
});

When('a KPanel renders with header, body, and footer slots', async ({}) => {
  // Step: When a KPanel renders with header, body, and footer slots
  // From: docs/features/components/layout-containers.feature:22:5
});

Then('the header shows the panel title with optional icons', async ({}) => {
  // Step: Then the header shows the panel title with optional icons
  // From: docs/features/components/layout-containers.feature:23:5
});

Then('the body contains the main card contents', async ({}) => {
  // Step: And the body contains the main card contents
  // From: docs/features/components/layout-containers.feature:24:5
});

Then('the footer contains action buttons aligned according to slot configuration', async ({}) => {
  // Step: And the footer contains action buttons aligned according to slot configuration
  // From: docs/features/components/layout-containers.feature:25:5
});

When('the accordion renders with {int} sections', async ({}, arg: number) => {
  // Step: When the accordion renders with 3 sections
  // From: docs/features/components/layout-containers.feature:32:5
});

When('section {int} is initially expanded', async ({}, arg: number) => {
  // Step: And section 1 is initially expanded
  // From: docs/features/components/layout-containers.feature:33:5
});

When('the user clicks the header of section {int}', async ({}, arg: number) => {
  // Step: When the user clicks the header of section 2
  // From: docs/features/components/layout-containers.feature:34:5
});

Then('section {int} expands to reveal its content', async ({}, arg: number) => {
  // Step: Then section 2 expands to reveal its content
  // From: docs/features/components/layout-containers.feature:35:5
});

Then('if singleExpand is true, section {int} collapses automatically', async ({}, arg: number) => {
  // Step: And if singleExpand is true, section 1 collapses automatically
  // From: docs/features/components/layout-containers.feature:36:5
});

When('the user clicks the {string} tab button', async ({}, arg: string) => {
  // Step: When the user clicks the "Configuration" tab button
  // From: docs/features/components/layout-containers.feature:43:5
});

Then('the {string} tab becomes active with highlighted underline', async ({}, arg: string) => {
  // Step: Then the "Configuration" tab becomes active with highlighted underline
  // From: docs/features/components/layout-containers.feature:44:5
});

Then('the {string} tab content is hidden', async ({}, arg: string) => {
  // Step: And the "General" tab content is hidden
  // From: docs/features/components/layout-containers.feature:45:5
});

Then('the {string} tab content is displayed', async ({}, arg: string) => {
  // Step: And the "Configuration" tab content is displayed
  // From: docs/features/components/layout-containers.feature:46:5
});

When('the user interacts with hierarchical multi-tabs', async ({}) => {
  // Step: When the user interacts with hierarchical multi-tabs
  // From: docs/features/components/layout-containers.feature:50:5
});

Then('tab groups can be opened, closed, pinned, or reordered dynamically', async ({}) => {
  // Step: Then tab groups can be opened, closed, pinned, or reordered dynamically
  // From: docs/features/components/layout-containers.feature:51:5
});

Then('the modal dialog animates into view centered on screen', async ({}) => {
  // Step: Then the modal dialog animates into view centered on screen
  // From: docs/features/components/overlays-dialogs.feature:13:5
});

Then('a semi-transparent dark backdrop covers the background', async ({}) => {
  // Step: And a semi-transparent dark backdrop covers the background
  // From: docs/features/components/overlays-dialogs.feature:14:5
});

Then('body scrolling is locked', async ({}) => {
  // Step: And body scrolling is locked
  // From: docs/features/components/overlays-dialogs.feature:15:5
});

When('the user clicks the {string} button or presses Escape', async ({}, arg: string) => {
  // Step: When the user clicks the "Cancel" button or presses Escape
  // From: docs/features/components/overlays-dialogs.feature:16:5
});

Then('the modal closes and backdrop fades out', async ({}) => {
  // Step: Then the modal closes and backdrop fades out
  // From: docs/features/components/overlays-dialogs.feature:17:5
});

Then('background scroll is unlocked', async ({}) => {
  // Step: And background scroll is unlocked
  // From: docs/features/components/overlays-dialogs.feature:18:5
});

When('the user clicks the dropdown trigger button', async ({}) => {
  // Step: When the user clicks the dropdown trigger button
  // From: docs/features/components/overlays-dialogs.feature:25:5
});

Then('the floating popover menu opens anchored to the button', async ({}) => {
  // Step: Then the floating popover menu opens anchored to the button
  // From: docs/features/components/overlays-dialogs.feature:26:5
});

When('the user clicks anywhere outside the popover', async ({}) => {
  // Step: When the user clicks anywhere outside the popover
  // From: docs/features/components/overlays-dialogs.feature:27:5
});

Then('the dropdown closes via click-outside directive', async ({}) => {
  // Step: Then the dropdown closes via click-outside directive
  // From: docs/features/components/overlays-dialogs.feature:28:5
});

When('the user right-clicks on the target area', async ({}) => {
  // Step: When the user right-clicks on the target area
  // From: docs/features/components/overlays-dialogs.feature:35:5
});

Then('the custom context menu opens at the exact mouse cursor coordinates', async ({}) => {
  // Step: Then the custom context menu opens at the exact mouse cursor coordinates
  // From: docs/features/components/overlays-dialogs.feature:36:5
});

When('the user clicks {string} from the menu', async ({}, arg: string) => {
  // Step: When the user clicks "Copy Link" from the menu
  // From: docs/features/components/overlays-dialogs.feature:37:5
});

Then('the action is executed and the menu immediately closes', async ({}) => {
  // Step: Then the action is executed and the menu immediately closes
  // From: docs/features/components/overlays-dialogs.feature:38:5
});

When('the user hovers over an icon with a tooltip', async ({}) => {
  // Step: When the user hovers over an icon with a tooltip
  // From: docs/features/components/overlays-dialogs.feature:45:5
});

Then('after a 200ms delay, the tooltip balloon appears with descriptive text', async ({}) => {
  // Step: Then after a 200ms delay, the tooltip balloon appears with descriptive text
  // From: docs/features/components/overlays-dialogs.feature:46:5
});

When('the user moves the mouse away', async ({}) => {
  // Step: When the user moves the mouse away
  // From: docs/features/components/overlays-dialogs.feature:47:5
});

Then('the tooltip balloon disappears smoothly', async ({}) => {
  // Step: Then the tooltip balloon disappears smoothly
  // From: docs/features/components/overlays-dialogs.feature:48:5
});

When('the user clicks the single-select combobox dropdown trigger', async ({}) => {
  // Step: When the user clicks the single-select combobox dropdown trigger
  // From: docs/features/components/selection-controls.feature:12:5
});

Then('the dropdown menu opens with available options', async ({}) => {
  // Step: Then the dropdown menu opens with available options
  // From: docs/features/components/selection-controls.feature:13:5
});

When('the user clicks the option {string}', async ({}, arg: string) => {
  // Step: When the user clicks the option "Item 1"
  // From: docs/features/components/selection-controls.feature:14:5
});

Then('the dropdown menu closes automatically', async ({}) => {
  // Step: Then the dropdown menu closes automatically
  // From: docs/features/components/selection-controls.feature:15:5
});

Then('the combobox display shows {string}', async ({}, arg: string) => {
  // Step: And the combobox display shows "Item 1"
  // From: docs/features/components/selection-controls.feature:16:5
});

Then('the bound modelValue equals {string}', async ({}, arg: string) => {
  // Step: And the bound modelValue equals "Item 1"
  // From: docs/features/components/selection-controls.feature:17:5
});

When('the user opens the multi-select combobox', async ({}) => {
  // Step: When the user opens the multi-select combobox
  // From: docs/features/components/selection-controls.feature:21:5
});

When('types {string} into the search input', async ({}, arg: string) => {
  // Step: And types "Item 2" into the search input
  // From: docs/features/components/selection-controls.feature:22:5
});

Then('only matching options containing {string} are displayed in the list', async ({}, arg: string) => {
  // Step: Then only matching options containing "Item 2" are displayed in the list
  // From: docs/features/components/selection-controls.feature:23:5
});

When('the user checks {string}', async ({}, arg: string) => {
  // Step: When the user checks "Item 2"
  // From: docs/features/components/selection-controls.feature:24:5
});

Then('the combobox shows {int} selected item', async ({}, arg: number) => {
  // Step: Then the combobox shows 1 selected item
  // From: docs/features/components/selection-controls.feature:25:5
});

Then('the dropdown menu remains open for further selections', async ({}) => {
  // Step: And the dropdown menu remains open for further selections
  // From: docs/features/components/selection-controls.feature:26:5
});

Then('the guide mandates translation-first development using useKatluxI18n', async ({}) => {
  // Step: Then the guide mandates translation-first development using useKatluxI18n
  // From: docs/features/developers/developer-guides.feature:15:5
});

Then('hardcoded UI strings are strictly forbidden', async ({}) => {
  // Step: And hardcoded UI strings are strictly forbidden
  // From: docs/features/developers/developer-guides.feature:16:5
});

Then('fallback translation keys are demonstrated', async ({}) => {
  // Step: And fallback translation keys are demonstrated
  // From: docs/features/developers/developer-guides.feature:17:5
});

Then('the guide explains the three preset layers:', async ({}, dataTable: DataTable) => {
  // Step: Then the guide explains the three preset layers:
  // From: docs/features/developers/developer-guides.feature:24:5
});

Then('the guide documents the ADataProvider abstract contract', async ({}) => {
  // Step: Then the guide documents the ADataProvider abstract contract
  // From: docs/features/developers/developer-guides.feature:35:5
});

Then('details the lifecycle methods:', async ({}, dataTable: DataTable) => {
  // Step: And details the lifecycle methods:
  // From: docs/features/developers/developer-guides.feature:36:5
});

Given('views the {string} showcase section', async ({}, arg: string) => {
  // Step: And views the "Virtual Scrolling & Virtual Pagination" showcase section
  // From: docs/features/components/selection-controls.feature:30:5
});

Given('the combobox is connected to a CFlatClientDataProvider with {int} items and pageSize {int}', async ({}, arg: number, arg1: number) => {
  // Step: And the combobox is connected to a CFlatClientDataProvider with 500 items and pageSize 20
  // From: docs/features/components/selection-controls.feature:31:5
});

When('the user opens the virtual combobox dropdown', async ({}) => {
  // Step: When the user opens the virtual combobox dropdown
  // From: docs/features/components/selection-controls.feature:32:5
});

Then('the dropdown viewport initializes with a virtual container', async ({}) => {
  // Step: Then the dropdown viewport initializes with a virtual container
  // From: docs/features/components/selection-controls.feature:33:5
});

Then('only approximately {int} to {int} DOM nodes are mounted despite having {int} total records', async ({}, arg: number, arg1: number, arg2: number) => {
  // Step: And only approximately 15 to 20 DOM nodes are mounted despite having 500 total records
  // From: docs/features/components/selection-controls.feature:34:5
});

When('the user scrolls the virtual list to the bottom', async ({}) => {
  // Step: When the user scrolls the virtual list to the bottom
  // From: docs/features/components/selection-controls.feature:35:5
});

Then('the provider automatically fetches page {int}', async ({}, arg: number) => {
  // Step: Then the provider automatically fetches page 2
  // From: docs/features/components/selection-controls.feature:36:5
});

Then('the virtual viewport smoothly slides to display the newly visible window of items', async ({}) => {
  // Step: And the virtual viewport smoothly slides to display the newly visible window of items
  // From: docs/features/components/selection-controls.feature:37:5
});

Then('no DOM bloat occurs', async ({}) => {
  // Step: And no DOM bloat occurs
  // From: docs/features/components/selection-controls.feature:38:5
});

When('the user clicks an unchecked checkbox', async ({}) => {
  // Step: When the user clicks an unchecked checkbox
  // From: docs/features/components/selection-controls.feature:45:5
});

Then('the checkbox state changes to checked', async ({}) => {
  // Step: Then the checkbox state changes to checked
  // From: docs/features/components/selection-controls.feature:46:5
});

Then('its bound boolean modelValue updates to true', async ({}) => {
  // Step: And its bound boolean modelValue updates to true
  // From: docs/features/components/selection-controls.feature:47:5
});

When('the user clicks the checkbox again', async ({}) => {
  // Step: When the user clicks the checkbox again
  // From: docs/features/components/selection-controls.feature:48:5
});

Then('the checkbox state changes to unchecked and modelValue updates to false', async ({}) => {
  // Step: Then the checkbox state changes to unchecked and modelValue updates to false
  // From: docs/features/components/selection-controls.feature:49:5
});

When('the user clicks radio button {string}', async ({}, arg: string) => {
  // Step: When the user clicks radio button "Option B"
  // From: docs/features/components/selection-controls.feature:53:5
});

Then('{string} becomes selected', async ({}, arg: string) => {
  // Step: Then "Option B" becomes selected
  // From: docs/features/components/selection-controls.feature:54:5
});

Then('previously selected {string} becomes unselected', async ({}, arg: string) => {
  // Step: And previously selected "Option A" becomes unselected
  // From: docs/features/components/selection-controls.feature:55:5
});

When('the user drags the slider thumb from {int} to {int}', async ({}, arg: number, arg1: number) => {
  // Step: When the user drags the slider thumb from 20 to 65
  // From: docs/features/components/selection-controls.feature:62:5
});

Then('the slider value updates to {int}', async ({}, arg: number) => {
  // Step: Then the slider value updates to 65
  // From: docs/features/components/selection-controls.feature:63:5
});

Then('the tooltip reflects {string}', async ({}, arg: string) => {
  // Step: And the tooltip reflects "65"
  // From: docs/features/components/selection-controls.feature:64:5
});

When('the user drags the lower handle to {int} and the upper handle to {int}', async ({}, arg: number, arg1: number) => {
  // Step: When the user drags the lower handle to 10 and the upper handle to 80
  // From: docs/features/components/selection-controls.feature:68:5
});

Then('the bound modelValue updates to [{int}, {int}]', async ({}, arg: number, arg1: number) => {
  // Step: Then the bound modelValue updates to [10, 80]
  // From: docs/features/components/selection-controls.feature:69:5
});

Then('the highlighted track spans between {int}% and {int}%', async ({}, arg: number, arg1: number) => {
  // Step: And the highlighted track spans between 10% and 80%
  // From: docs/features/components/selection-controls.feature:70:5
});

Given('a popup container is open with directive v-click-outside', async ({}) => {
  // Step: Given a popup container is open with directive v-click-outside
  // From: docs/features/directives/click-outside.feature:11:5
});

When('the user clicks inside the boundaries of the popup', async ({}) => {
  // Step: When the user clicks inside the boundaries of the popup
  // From: docs/features/directives/click-outside.feature:12:5
});

Then('the popup remains open', async ({}) => {
  // Step: Then the popup remains open
  // From: docs/features/directives/click-outside.feature:13:5
});

When('the user clicks anywhere on the document outside the popup container', async ({}) => {
  // Step: When the user clicks anywhere on the document outside the popup container
  // From: docs/features/directives/click-outside.feature:14:5
});

Then('the popup triggers its dismiss callback and closes', async ({}) => {
  // Step: Then the popup triggers its dismiss callback and closes
  // From: docs/features/directives/click-outside.feature:15:5
});

Given('a toggle button has an ignore attribute or class for the click-outside handler', async ({}) => {
  // Step: Given a toggle button has an ignore attribute or class for the click-outside handler
  // From: docs/features/directives/click-outside.feature:18:5
});

When('the user clicks the toggle button while the dropdown is open', async ({}) => {
  // Step: When the user clicks the toggle button while the dropdown is open
  // From: docs/features/directives/click-outside.feature:19:5
});

Then('the dropdown toggles closed cleanly without double-trigger conflicts', async ({}) => {
  // Step: Then the dropdown toggles closed cleanly without double-trigger conflicts
  // From: docs/features/directives/click-outside.feature:20:5
});

When('the user leaves the {string} textbox empty and blurs the field', async ({}, arg: string) => {
  // Step: When the user leaves the "Full Name" textbox empty and blurs the field
  // From: docs/features/directives/validation.feature:14:5
});

Then('the textbox displays an {string} border color', async ({}, arg: string) => {
  // Step: Then the textbox displays an "error" border color
  // From: docs/features/directives/validation.feature:15:5
});

Then('the validation message displays {string}', async ({}, arg: string) => {
  // Step: And the validation message displays "This field is required"
  // From: docs/features/directives/validation.feature:16:5
});

When('the user types {string} into the field', async ({}, arg: string) => {
  // Step: When the user types "Grace Hopper" into the field
  // From: docs/features/directives/validation.feature:17:5
});

Then('the validation state switches to {string}', async ({}, arg: string) => {
  // Step: Then the validation state switches to "success"
  // From: docs/features/directives/validation.feature:18:5
});

Then('the validation text changes to {string}', async ({}, arg: string) => {
  // Step: And the validation text changes to "Name is valid"
  // From: docs/features/directives/validation.feature:19:5
});

When('an input enters state {string} with message {string}', async ({}, arg: string, arg1: string) => {
  // Step: When an input enters state "success" with message "Input is valid"
  // From: docs/features/directives/validation.feature:25:5
});

Then('the input borders and icons reflect the {string} theme', async ({}, arg: string) => {
  // Step: Then the input borders and icons reflect the "success" theme
  // From: docs/features/directives/validation.feature:26:5
});

Then('the helper text beneath the input reads {string}', async ({}, arg: string) => {
  // Step: And the helper text beneath the input reads "Input is valid"
  // From: docs/features/directives/validation.feature:27:5
});

When('the user types {string} into the unique username input', async ({}, arg: string) => {
  // Step: When the user types "admin" into the unique username input
  // From: docs/features/directives/validation.feature:39:5
});

Then('a debounced loader icon appears inside the input', async ({}) => {
  // Step: Then a debounced loader icon appears inside the input
  // From: docs/features/directives/validation.feature:40:5
});

When('the async check resolves with conflict', async ({}) => {
  // Step: When the async check resolves with conflict
  // From: docs/features/directives/validation.feature:41:5
});

Then('the state switches to {string}', async ({}, arg: string) => {
  // Step: Then the state switches to "error"
  // From: docs/features/directives/validation.feature:42:5
});

Then('the validationText shows {string}', async ({}, arg: string) => {
  // Step: And the validationText shows "Username is already taken"
  // From: docs/features/directives/validation.feature:43:5
});

Then('the introductory text displays {string}', async ({}, arg: string) => {
  // Step: And the introductory text displays "Welcome to the Katlux Community!"
  // From: docs/features/home/community.feature:12:5
});

Then('a panel for {string} is visible', async ({}, arg: string) => {
  // Step: And a panel for "💬 GitHub Discussions" is visible
  // From: docs/features/home/community.feature:13:5
});

Then('a link to {string} is present with target {string}', async ({}, arg: string, arg1: string) => {
  // Step: And a link to "https://github.com/katlux-ui/KatluxShowcase/discussions" is present with target "_blank"
  // From: docs/features/home/community.feature:14:5
});

Then('the page outlines the core steps:', async ({}, dataTable: DataTable) => {
  // Step: And the page outlines the core steps:
  // From: docs/features/home/getting-started.feature:12:5
});

Given('the page contains a live preview of a basic Katlux form', async ({}) => {
  // Step: Given the page contains a live preview of a basic Katlux form
  // From: docs/features/home/getting-started.feature:20:5
});

When('the user views the {string} tab', async ({}, arg: string) => {
  // Step: When the user views the "Quick Start" tab
  // From: docs/features/home/installation.feature:11:5
});

Then('the page displays the Nuxt CLI initialization command {string}', async ({}, arg: string) => {
  // Step: Then the page displays the Nuxt CLI initialization command "npx nuxi@latest init my-katlux-app"
  // From: docs/features/home/installation.feature:12:5
});

Then('the page displays the package install command {string}', async ({}, arg: string) => {
  // Step: And the page displays the package install command "npm install @katlux/toolkit@alpha"
  // From: docs/features/home/installation.feature:13:5
});

Then('the page displays the module configuration for {string} registering {string}', async ({}, arg: string, arg1: string) => {
  // Step: And the page displays the module configuration for "nuxt.config.ts" registering "@katlux/toolkit"
  // From: docs/features/home/installation.feature:14:5
});

When('the user clicks the {string} tab', async ({}, arg: string) => {
  // Step: When the user clicks the "Production Setup" tab
  // From: docs/features/home/installation.feature:17:5
});

Then('the active tab displays the production-grade installation command containing:', async ({}, dataTable: DataTable) => {
  // Step: Then the active tab displays the production-grade installation command containing:
  // From: docs/features/home/installation.feature:18:5
});

Then('the page shows advanced {string} options including build transpile and optimizeDeps', async ({}, arg: string) => {
  // Step: And the page shows advanced "nuxt.config.ts" options including build transpile and optimizeDeps
  // From: docs/features/home/installation.feature:25:5
});

Then('the subtitle should describe {string}', async ({}, arg: string) => {
  // Step: And the subtitle should describe "A robust, environment-agnostic ecosystem for Nuxt 3"
  // From: docs/features/home/landing-page.feature:12:5
});

Then('the page displays an {string} primary button linking to {string}', async ({}, arg: string, arg1: string) => {
  // Step: And the page displays an "Install" primary button linking to "/home/install"
  // From: docs/features/home/landing-page.feature:13:5
});

Then('the page displays a {string} button linking to {string}', async ({}, arg: string, arg1: string) => {
  // Step: And the page displays a "Getting Started" button linking to "/home/getting-started"
  // From: docs/features/home/landing-page.feature:14:5
});

Then('the page should present the three core pillars:', async ({}, dataTable: DataTable) => {
  // Step: Then the page should present the three core pillars:
  // From: docs/features/home/landing-page.feature:17:5
});

Then('the performance section describes handling {string} rows in real time', async ({}, arg: string) => {
  // Step: And the performance section describes handling "1,000,000 (1 million)" rows in real time
  // From: docs/features/home/taskrecorder.feature:12:5
});

Then('the page highlights the {string} custom visual preset', async ({}, arg: string) => {
  // Step: And the page highlights the "cyber-brand" custom visual preset
  // From: docs/features/home/taskrecorder.feature:13:5
});

Then('the clone instructions show:', async ({}, docString: string) => {
  // Step: And the clone instructions show:
  // From: docs/features/home/taskrecorder.feature:14:5
});

Given('the showcase application is loaded with the default preset', async ({}) => {
  // Step: Given the showcase application is loaded with the default preset
  // From: docs/features/presetting/presets.feature:11:5
});

When('the user selects the {string} preset from the preset switcher', async ({}, arg: string) => {
  // Step: When the user selects the "Modern" preset from the preset switcher
  // From: docs/features/presetting/presets.feature:12:5
});

Then('all buttons, inputs, panels, and tables transition to modern border radii and refined shadow elevations', async ({}) => {
  // Step: Then all buttons, inputs, panels, and tables transition to modern border radii and refined shadow elevations
  // From: docs/features/presetting/presets.feature:13:5
});

When('the user toggles dark mode', async ({}) => {
  // Step: When the user toggles dark mode
  // From: docs/features/presetting/presets.feature:14:5
});

Then('CSS custom properties like {string} and {string} swap to their dark palette values', async ({}, arg: string, arg1: string) => {
  // Step: Then CSS custom properties like "--bg-surface" and "--font-color" swap to their dark palette values
  // From: docs/features/presetting/presets.feature:15:5
});

Then('the design tokens table displays all token names, category groupings, and default CSS values:', async ({}, dataTable: DataTable) => {
  // Step: Then the design tokens table displays all token names, category groupings, and default CSS values:
  // From: docs/features/presetting/presets.feature:19:5
});

When('the developer scaffolds a custom preset extending a base preset with the Katlux CLI', async ({}) => {
  // Step: When the developer scaffolds a custom preset extending a base preset with the Katlux CLI
  // From: docs/features/presetting/presets.feature:28:5
});

Then('the guide explains that any preset can be token-only without differentiating structural types', async ({}) => {
  // Step: Then the guide explains that any preset can be token-only without differentiating structural types
  // From: docs/features/presetting/presets.feature:29:5
});

Then('inheritance cascades dynamically via multi-preset activePreset configuration without copying files from the base preset', async ({}) => {
  // Step: And inheritance cascades dynamically via multi-preset activePreset configuration without copying files from the base preset
  // From: docs/features/presetting/presets.feature:30:5
});

When('a data request is executed using strategy {string}', async ({}, arg: string) => {
  // Step: When a data request is executed using strategy "Memory"
  // From: docs/features/providers/cache-providers.feature:11:5
});

Then('the first request hits the source endpoint', async ({}) => {
  // Step: Then the first request hits the source endpoint
  // From: docs/features/providers/cache-providers.feature:12:5
});

Then('writes the response payload to storage {string} with key {string}', async ({}, arg: string, arg1: string) => {
  // Step: And writes the response payload to storage "In-Memory Map" with key "users_list_page_1"
  // From: docs/features/providers/cache-providers.feature:13:5
});

When('the same request is triggered again within TTL duration', async ({}) => {
  // Step: When the same request is triggered again within TTL duration
  // From: docs/features/providers/cache-providers.feature:14:5
});

Then('the data is retrieved directly from {string} without a network request', async ({}, arg: string) => {
  // Step: Then the data is retrieved directly from "In-Memory Map" without a network request
  // From: docs/features/providers/cache-providers.feature:15:5
});

Then('response time is near-instantaneous \\(< 5ms)', async ({}) => {
  // Step: And response time is near-instantaneous (< 5ms)
  // From: docs/features/providers/cache-providers.feature:16:5
});

Given('cached entries exist in the provider', async ({}) => {
  // Step: Given cached entries exist in the provider
  // From: docs/features/providers/cache-providers.feature:27:5
});

When('the user triggers a {string} action', async ({}, arg: string) => {
  // Step: When the user triggers a "Hard Refresh (Bust Cache)" action
  // From: docs/features/providers/cache-providers.feature:28:5
});

Then('all cached entries for that key are cleared', async ({}) => {
  // Step: Then all cached entries for that key are cleared
  // From: docs/features/providers/cache-providers.feature:29:5
});

Then('the subsequent query dispatches an actual network request to re-fetch live data', async ({}) => {
  // Step: And the subsequent query dispatches an actual network request to re-fetch live data
  // From: docs/features/providers/cache-providers.feature:30:5
});

Given('a CFlatClientDataProvider is loaded in-memory with {int} items and pageSize {int}', async ({}, arg: number, arg1: number) => {
  // Step: And a CFlatClientDataProvider is loaded in-memory with 100 items and pageSize 10
  // From: docs/features/providers/data-providers.feature:12:5
});

When('the provider requests page {int}', async ({}, arg: number) => {
  // Step: When the provider requests page 3
  // From: docs/features/providers/data-providers.feature:13:5
});

Then('items with indices {int} to {int} are returned synchronously', async ({}, arg: number, arg1: number) => {
  // Step: Then items with indices 21 to 30 are returned synchronously
  // From: docs/features/providers/data-providers.feature:14:5
});

Then('totalPages equals {int}', async ({}, arg: number) => {
  // Step: And totalPages equals 10
  // From: docs/features/providers/data-providers.feature:15:5
});

Then('totalRecords equals {int}', async ({}, arg: number) => {
  // Step: And totalRecords equals 100
  // From: docs/features/providers/data-providers.feature:16:5
});

Given('the provider is configured with endpoint {string}', async ({}, arg: string) => {
  // Step: And the provider is configured with endpoint "/api/users"
  // From: docs/features/providers/data-providers.feature:23:5
});

When('the user applies filter {string} and sorts by {string} descending', async ({}, arg: string, arg1: string) => {
  // Step: When the user applies filter "role=admin" and sorts by "created_at" descending
  // From: docs/features/providers/data-providers.feature:24:5
});

Then('an HTTP GET request is dispatched to {string}', async ({}, arg: string) => {
  // Step: Then an HTTP GET request is dispatched to "/api/users?page=1&pageSize=10&sort=created_at&order=desc&role=admin"
  // From: docs/features/providers/data-providers.feature:25:5
});

Then('the loading state emits true during the network request', async ({}) => {
  // Step: And the loading state emits true during the network request
  // From: docs/features/providers/data-providers.feature:26:5
});

When('a root tree node with ID {string} is expanded', async ({}, arg: string) => {
  // Step: When a root tree node with ID "folder-42" is expanded
  // From: docs/features/providers/data-providers.feature:33:5
});

Then('the tree data provider sends a child request with parentId {string}', async ({}, arg: string) => {
  // Step: Then the tree data provider sends a child request with parentId "folder-42"
  // From: docs/features/providers/data-providers.feature:34:5
});

Then('once resolved, the child nodes are injected into {string} without reloading the rest of the tree', async ({}, arg: string) => {
  // Step: And once resolved, the child nodes are injected into "folder-42" without reloading the rest of the tree
  // From: docs/features/providers/data-providers.feature:35:5
});

When('{int} concurrent UI widgets request the same data resource {string} at the same instant', async ({}, arg: number, arg1: string) => {
  // Step: When 5 concurrent UI widgets request the same data resource "/api/config" at the same instant
  // From: docs/features/providers/request-providers.feature:12:5
});

Then('the RequestProvider collapses all {int} calls into a single underlying HTTP call', async ({}, arg: number) => {
  // Step: Then the RequestProvider collapses all 5 calls into a single underlying HTTP call
  // From: docs/features/providers/request-providers.feature:13:5
});

Then('all {int} promises resolve with the identical response data once received', async ({}, arg: number) => {
  // Step: And all 5 promises resolve with the identical response data once received
  // From: docs/features/providers/request-providers.feature:14:5
});

Given('maximum concurrent requests is configured to {int}', async ({}, arg: number) => {
  // Step: And maximum concurrent requests is configured to 2
  // From: docs/features/providers/request-providers.feature:21:5
});

When('{int} tasks are submitted with priorities ranging from {int} to {int}', async ({}, arg: number, arg1: number, arg2: number) => {
  // Step: When 10 tasks are submitted with priorities ranging from 1 to 5
  // From: docs/features/providers/request-providers.feature:22:5
});

Then('only {int} requests are executed in parallel at any moment', async ({}, arg: number) => {
  // Step: Then only 2 requests are executed in parallel at any moment
  // From: docs/features/providers/request-providers.feature:23:5
});

Then('high-priority tasks \\(priority {int}) jump ahead in the queue before lower-priority tasks', async ({}, arg: number) => {
  // Step: And high-priority tasks (priority 5) jump ahead in the queue before lower-priority tasks
  // From: docs/features/providers/request-providers.feature:24:5
});

When('a provider is registered under key {string}', async ({}, arg: string) => {
  // Step: When a provider is registered under key "userProfileProvider"
  // From: docs/features/providers/request-providers.feature:31:5
});

Then('any component can access the singleton instance via the registry without prop-drilling', async ({}) => {
  // Step: Then any component can access the singleton instance via the registry without prop-drilling
  // From: docs/features/providers/request-providers.feature:32:5
});
