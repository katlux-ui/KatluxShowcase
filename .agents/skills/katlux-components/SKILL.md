---
name: katlux-components
description: Complete Katlux UI component API reference covering all props, slots, events, and usage examples. Covers layout containers, form inputs, data display, trees, navigation, feedback utilities, chart blocks, eCommerce blocks, and directives. Use this skill for any task involving Katlux Vue components.
---

# Katlux Toolkit: Component Reference

## 2.1. Layout & Containers

### `KLayout`
- **Purpose**: Unified, slot-driven top-level application layout container. Adapts automatically based on slot presence (`header`, `aside`, `main`, `footer`) and dynamically forwards all slots to preset implementations.
- **Slots**:
| Slot | Scope | Description |
| --- | --- | --- |
| `header` | None | Top application header, navigation bar, and branding |
| `aside` | None | Sidebar / navigation tree / contextual drawer. When omitted, aside column collapses automatically and `main` expands to 100% width |
| `main` | None | Main application content area. If `#main` is not explicitly named, the default slot falls back here |
| `footer` | None | Application footer, status bar, and legal notices |
| `[custom]` | Dynamic | Any custom slot (`toolbar`, `statusbar`, `banner`, etc.) dynamically forwarded to preset components |
- **Presence-Based Adaptation**:
  No `variant` prop is needed. When `#aside` is not passed (e.g. checkout, login, or canvas view), `KLayout` automatically collapses the aside grid column and expands `#main` to full width.
- **Example Usage (Pug)**:
```pug
// Standard App Layout
KLayout
  template(#header)
    AppHeader
  template(#aside)
    TreeNavigation
  template(#main)
    NuxtPage
  template(#footer)
    AppFooter

// Checkout / Full-Width (omitting #aside)
KLayout
  template(#header)
    CheckoutHeader
  template(#main)
    CheckoutForm
  template(#footer)
    CheckoutFooter
```

### `KGrid`
- **Purpose**: Flexbox-based layout container.
- **Props**:
| Prop | Type | Default | Accepted Values | Description |
| --- | --- | --- | --- | --- |
| `direction` | `string` | `'row'` | `'row'`, `'column'` | Flex direction |
| `wrap` | `string` | `'wrap'` | `'wrap'`, `'nowrap'` | Flex wrap |
| `flexChild` | `boolean` | `false` | `true`, `false` | Apply flex: 1 to child |
| `align` | `string` | `'start'` | `'start'`, `'center'`, `'end'`, `'stretch'`, `'baseline'` | Align items |
| `justify` | `string` | `'start'` | `'start'`, `'center'`, `'end'`, `'space-between'`, `'around'`, `'evenly'` | Justify content |
| `noGap` | `boolean` | `false` | `true`, `false` | Remove default grid gaps |
| `gap` | `string` | `'1rem'` | Any CSS gap value | Custom gap between items |
| `columns` | `number \| string` | `undefined` | e.g. `4` or `'repeat(12, 1fr)'` | Grid columns layout |
- **Slots**: `default` (Primary content grid items)

### `KPanel`
- **Purpose**: Content container with structured regions.
- **Props**:
| Prop | Type | Default | Accepted Values | Description |
| --- | --- | --- | --- | --- |
| `title` | `string` | `''` | Any string | Header title text |
| `type` | `string` | `'default'` | `'default'`, `'primary'`, `'danger'`, `'success'`, `'warning'`, `'info'` | Semantic color theme |
| `noGap` | `boolean` | `true` | `true`, `false` | Remove internal padding |
| `flexContent` | `boolean` | `false` | `true`, `false` | Make content area flex column |
| `scrollable` | `boolean` | `false` | `true`, `false` | Enable internal scrolling |
| `noBorder` | `boolean` | `false` | `true`, `false` | Hide panel border |
| `height` | `string` | `undefined` | Any CSS height | Fixed panel height |
- **Slots**:
| Slot | Description |
| --- | --- |
| `header` | Replaces title in header |
| `default` | Main body content |
| `footer` | Bottom action/info area |

### `KAccordion` / `KAccordionItem`
- **Purpose**: Collapsible content sections with two-way data binding (`v-model`) support.
- **KAccordion Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `v-model` / `modelValue` | `string \| string[] \| number \| number[]` | `undefined` | ID or array of IDs of active open panel(s) with two-way binding |
| `multiOpen` | `boolean` | `false` | Allow multiple items open simultaneously |
- **KAccordion Events**:
| Event | Payload | Description |
| --- | --- | --- |
| `@update:modelValue` | `(value: string \| string[] \| number \| number[])` | Emitted when open panel ID(s) change |
| `@change` | `(value: string \| string[] \| number \| number[])` | Emitted when open panel ID(s) change |
- **KAccordionItem Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `id` | `string \| number` | auto index | Identifier matching `v-model` |
| `title` | `string` | **Required** | Header text |
| `isOpen` | `boolean` | `false` | Initial expansion state (uncontrolled mode) |
- **Slots**: `default` (Content inside the item).
- **Example Usage (Pug)**:
```pug
KAccordion(v-model="activeSection")
  KAccordionItem(id="general" title="General Settings")
    p Settings content
  KAccordionItem(id="security" title="Security")
    p Security content
```

### `KTabs` / `KTabItem`
- **Purpose**: Tabbed navigation container with built-in two-way binding support.
- **KTabs Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `v-model` / `modelValue` | `number \| string` | `undefined` | Active tab value, name, title, or 0-based numeric index with two-way binding |
| `v-model:activeTab` / `activeTab` | `number \| string` | `undefined` | Alternative explicit named property for two-way binding |
- **KTabs Events**:
| Event | Payload | Description |
| --- | --- | --- |
| `@update:modelValue` | `(val: number \| string)` | Fired when active tab changes (for `v-model`) |
| `@update:activeTab` | `(val: number \| string)` | Fired when active tab changes (for `v-model:activeTab`) |
| `@change` | `(val: number \| string)` | Fired whenever active tab is toggled |
- **KTabItem Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `title` | `string` | **Required** | Tab button label |
| `isOpen` | `boolean` | `false` | If true, this tab is active by default in uncontrolled mode |
| `value` | `string \| number` | `undefined` | Custom identifier emitted when selected |
| `name` | `string` | `undefined` | Optional name identifier for matching |
- **Slots**: `default` (Content shown when tab is active).
- **Keyboard Navigation & WAI-ARIA**:
  - Compliant with the **WAI-ARIA Tablist Pattern**. `ArrowRight` / `ArrowLeft` cyclically shift active tab. `Home` / `End` jump to first/last tab.
- **Example Usage (Pug)**:
```pug
KTabs(v-model="activeTab")
  KTabItem(title="Profile" value="profile")
    p Profile content
  KTabItem(title="Settings" value="settings")
    p Settings content
```

### `MultiTabs`
- **Purpose**: Manage complex layouts involving multiple tabs and vertical split screens dynamically.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `v-model` | `MultiTabsGroup[]` | **Required** | The active groupings of tabs. Each group represents a vertical split pane. |
- **Methods (Exposed via `ref`)**:
| Method | Params | Description |
| --- | --- | --- |
| `addTab(tab, groupId?)` | `(tab: MultiTabsTab, groupId?: string)` | Opens a new tab within the specified group (or defaults to the first group). |
| `splitScreen(initialTab?)` | `(initialTab?: MultiTabsTab)` | Creates a new vertical pane to the right, optionally initializing it with a tab. |
| `closeSplit(groupId)` | `(groupId: string)` | Closes the specified split screen pane. |
- **Slots**:
| Slot | Scope | Description |
| --- | --- | --- |
| `#tab-[id]` | `{ tab: MultiTabsTab }` | Render custom content for a specific tab by its ID. |
| `#empty` | None | Fallback content shown in a pane when it contains no tabs. |
- **Associated Types**:
  - **`MultiTabsGroup`**: `{ id: string, tabs: MultiTabsTab[] }`
  - **`MultiTabsTab`**: `{ id: string, title: string, isOpen: boolean }`

### `KModal`
- **Purpose**: Centered overlay dialog supporting both two-way `v-model` visibility and programmatic template ref controls.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `v-model` / `modelValue` | `boolean` | `false` | Controls dialog visibility with two-way data binding |
| `closeOnOutsideClick` | `boolean` | `true` | Whether to close when clicking the backdrop |
- **Events / Emits**:
| Event | Payload | Description |
| --- | --- | --- |
| `@update:modelValue` | `(opened: boolean)` | Emitted when modal visibility toggles |
- **Methods (Exposed via `ref`)**:
| Method | Params | Description |
| --- | --- | --- |
| `openModal()` | None | Sets `opened` to true |
| `closeModal()` | None | Sets `opened` to false |
- **Slots**:
| Slot | Description |
| --- | --- |
| `#header` | Title or custom header content |
| `#content` | Main body content |
| `#footer` | Action buttons (Confirm, Cancel, etc.) |

### `KLoader`
- **Props**:
| Prop | Type | Default | Accepted Values | Description |
| --- | --- | --- | --- | --- |
| `loading` | `boolean` | `false` | `true`, `false` | Toggle visibility |
| `overlay` | `boolean` | `false` | `true`, `false` | Cover parent container |
| `size` | `string` | `'medium'` | `'small'`, `'medium'`, `'large'` | Spinner dimensions |

### `KTooltip`
- **Purpose**: Hover-activated informational overlay.
- **Props**:
| Prop | Type | Default | Accepted Values | Description |
| --- | --- | --- | --- | --- |
| `text` | `string` | `''` | Any string | Plain text contents of the tooltip |
| `position` | `string` | `'top'` | `'top'`, `'bottom'`, `'left'`, `'right'` | Tooltip placement relative to the trigger element |
| `disabled` | `boolean` | `false` | `true`, `false` | Disable tooltip trigger |
- **Slots**: `default` (Trigger element), `content` (Optional custom tooltip text/markup).

---

## 2.2. Form & Input Components

### `KButton`
- **Props**:
| Prop | Type | Default | Accepted Values |
| --- | --- | --- | --- |
| `type` | `string` | `'default'` | `'default'`, `'primary'`, `'danger'`, `'success'`, `'warning'`, `'info'`, `'light'`, `'dark'` |
| `size` | `string` | `'medium'` | `'small'`, `'medium'`, `'large'` |
| `disabled` | `boolean` | `false` | Disables interaction |
| `loading` | `boolean` | `false` | Shows spinner and disables |
| `iconOnly` | `boolean` | `false` | Renders square 1:1 aspect-ratio icon button |
| `href` | `string` | `undefined` | Renders as `<a>` tag if provided |
- **Events**: `@click`
- **Slots**: `default` (Button label/content), `icon` (Optional custom icon slot)

### `KTextbox` / `KTextarea`
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `label` | `string` | `''` | There will be a label. |
| `v-model` | `string` | `''` | Input binding |
| `type` | `string` | `'text'` | Input type (`text`, `password`, `email`, etc.) |
| `placeholder` | `string` | `''` | Ghost text |
| `showClear` | `boolean` | `false` | (**Textbox only**) Show clear icon |
| `disabled` | `boolean` | `false` | Disable interactions |
| `readonly` | `boolean` | `false` | Make input read-only |
| `maxlength` | `number` | `undefined` | Character count limit |
| `rows` | `number` | `4` | (**Textarea only**) Initial height |
| `validation` | `'success' \| 'warning' \| 'error' \| null` | `null` | Semantic validation state |
| `validationText`| `string` | `''` | message to display below input |

### `KCheckbox` / `KRadiobox`
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `v-model` | `any` | `null` | Binding state |
| `label` | `string` | `''` | Label text |
| `value` | `any` | `undefined` | Value when selected |
| `disabled` | `boolean` | `false` | Disable input |
| `validation` | `'success' \| 'warning' \| 'error' \| null` | `null` | Semantic validation state |
| `validationText`| `string` | `''` | message to display below input |
- **Slots**:
| Slot | Description |
| --- | --- |
| `label` | Custom content for the checkbox label (overrides the `label` prop) |
| `default` | Fallback for the label area |

### `KSlider` / `KRangeSlider`
- **KSlider Props & Events**:
| Prop / Event | Type | Default | Description |
| --- | --- | --- | --- |
| `label` | `string` | `''` | Slider label |
| `v-model` / `modelValue` | `number` | `0` | Primary two-way binding value |
| `min` | `number` | `0` | Minimum possible value |
| `max` | `number` | `100` | Maximum possible value |
| `step` | `number` | `1` | Increment step |
| `disabled` | `boolean` | `false` | Disables slider |
| `@update:modelValue` | `(val: number)` | - | Emitted when slider value changes |

- **KRangeSlider Props & Events**:
| Prop / Event | Type | Default | Description |
| --- | --- | --- | --- |
| `label` | `string` | `''` | Range slider label |
| `v-model` / `modelValue` | `[number, number] \| number[]` | `undefined` | Tuple `[min, max]` two-way binding both handles |
| `v-model:minValue` / `minValue` | `number` | `0` | Lower range handle bound |
| `v-model:maxValue` / `maxValue` | `number` | `100` | Upper range handle bound |
| `min` | `number` | `0` | Minimum possible value |
| `max` | `number` | `100` | Maximum possible value |
| `step` | `number` | `1` | Increment step |
| `disabled` | `boolean` | `false` | Disables range slider |

### `KMaskTextbox`
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `label` | `string` | `''` | There will be a label. |
| `v-model` | `string` | `''` | Note: v-model emits the **RAW** (unmasked) value |
| `mask` | `string` | **Required** | Pattern (e.g., `'99/99/9999'`) |
| `placeholder` | `string` | `''` | Ghost text |
| `showClear` | `boolean` | `false` | Toggle clear icon |
| `disabled` | `boolean` | `false` | Disable interactions |
| `readonly` | `boolean` | `false` | Make input read-only |
- **Mask Tokens**: `9` (Digit), `A` (Alpha Upper), `a` (Alpha Lower), `L` (Alpha), `*` (Alphanumeric).

### `KCombobox`
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `label` | `string` | `''` | There will be a label. |
| `dataProvider` | `ADataProvider` | **Required** | Data source |
| `labelField` | `string` | **Required** | Field to display as label |
| `valueField` | `string` | `null` | Optional. Field to bind v-model with (primitive) |
| `v-model` | `any` | `null` | Selected item(s) (Object or Primitive if valueField is set) |
| `v-model:isOptionsOpen` | `boolean` | `undefined` | Controls dropdown visibility externally |
| `multiSelect` | `boolean` | `false` | Allow multiple selections |
| `searchbox` | `boolean` | `false` | Enable live search |
| `searchPlaceholder` | `string` | `'Search...'` | Placeholder for the search input |
| `v-model:searchtext` / `searchtext` | `string` | `''` | Live search input text with two-way binding |
| `closeOnSelect` | `boolean` | `false` | Auto-close dropdown on selection |
| `maxSelectedDisplay`| `number \| string \| boolean` | `false` | Max items to show in chip format |
| `disabled` | `boolean` | `false` | Disable interaction |
| `placeholder` | `string` | `'select'` | Ghost text |
| `visibleFields` | `string[]` | `null` | Fields to display in dropdown |
| `teleportTo` | `string` | `undefined` | Target element for dropdown teleportation |
| `fullWidth` | `boolean` | `true` | Whether the dropdown should match at least the anchor width |
| `validation` | `'success' \| 'warning' \| 'error' \| null` | `null` | Semantic validation state |
| `validationText`| `string` | `''` | message to display below input |
| `virtualScroll` | `boolean` | `true` | Enables virtual DOM windowing and virtual pagination on scroll |
| `itemHeight` | `number` | `40` | Fixed height in pixels for each option item during virtual scrolling |
| `buffer` | `number` | `5` | Number of extra buffered items rendered outside visible viewport |
- **Events / Emits**:
| Event | Payload | Description |
| --- | --- | --- |
| `@update:modelValue` | `(val: any)` | Emitted when selection changes |
| `@update:isOptionsOpen` | `(open: boolean)` | Emitted when dropdown visibility changes |
| `@update:searchtext` | `(text: string)` | Emitted when search input changes |
| `@scroll-state-change` | `(state: IVirtualScrollState)` | Emitted when virtual scroll window updates |
| `@change` | `(val: any)` | Emitted on option selection |

> [!TIP]
> **Virtual Scrolling & Virtual Pagination**: `KCombobox` automatically handles pagination when bound to a paginated `ADataProvider` (`pageSize > 0`). As the user scrolls down, nearing the bottom automatically triggers `dataProvider.setCurrentPage(currentPage + 1)` and appends the incoming page seamlessly.

### `KCompositeInput`
- **Purpose**: Combines a selection `KCombobox` with a secondary input element. Each selection item can define its own input component type and configuration via `inputConfig`.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `label` | `string` | `''` | There will be a label. |
| `selectionValue` | `any` | `null` | Current selection (e.g., language code) |
| `inputValue` | `any` | `''` | Input value for the active selection |
| `modelValue` | `ICompositeItem[]` | `[]` | Collection of active selection-value pairs |
| `dataProvider` | `ADataProvider` | **Required** | Data source for the selection combobox |
| `type` | `string` | `'textbox'` | Default input type: `'textbox'`, `'textarea'`, `'maskedtextbox'`, `'combobox'`, `'datepicker'`, `'datetimepicker'`, `'hourpicker'`. |
| `selectionSide` | `string` | `'left'` | `'left'` or `'right'` |
| `labelField` | `string` | `'label'` | Combobox label field |
| `valueField` | `string` | `'value'` | Combobox value field |
| `singleValue` | `boolean` | `false` | When true, maintains a single unified input value instead of per-selection values. |
| `validation` | `'success' \| 'warning' \| 'error' \| null` | `null` | Global validation state |
| `validationText`| `string` | `''` | Global validation message |

- **Per-Selection Config (`ICompositeInputConfig`)**: Each item in the `dataProvider` can include an `inputConfig` field with these properties:
| Property | Type | Description |
| --- | --- | --- |
| `type` | `CompositeInputType` | Input component to render (`'textbox'`, `'combobox'`, `'maskedtextbox'`, etc.) |
| `inputType` | `string` | HTML input type for textbox (`'email'`, `'tel'`, `'number'`, etc.) |
| `mask` | `string` | Mask pattern for maskedtextbox |
| `placeholder` | `string` | Input placeholder text |
| `inputDataProvider` | `ADataProvider` | For combobox type: separate data source for the secondary input |
| `inputLabelField` | `string` | For combobox type: label field for the secondary combobox |
| `validation` | `string` | Per-selection validation state |
| `validationText` | `string` | Per-selection validation message |

- **Usage Examples**:
```typescript
// Contact types with per-selection input config
const contactTypes = [
  { label: 'Email', code: 'email', inputConfig: { type: 'textbox', inputType: 'email', placeholder: 'user@example.com' } },
  { label: 'Phone', code: 'phone', inputConfig: { type: 'maskedtextbox', mask: '+99 (999) 999-9999' } },
]

// Cascading combobox (Country → City)
const countries = [
  { label: 'Turkey', code: 'tr', inputConfig: { type: 'combobox', inputDataProvider: turkishCitiesDP, inputLabelField: 'name' } },
  { label: 'Germany', code: 'de', inputConfig: { type: 'combobox', inputDataProvider: germanCitiesDP, inputLabelField: 'name' } },
]
```

### `KDropdown`
- **Purpose**: Floating dropdown panel with smart viewport-aware positioning.
- **Props**:
| Prop | Type | Default | Accepted Values | Description |
| --- | --- | --- | --- | --- |
| `v-model:isOpen` | `boolean` | `false` | `true`, `false` | Controls open/closed state |
| `fullWidth` | `boolean` | `false` | `true`, `false` | Sets min-width to match anchor element width |
| `anchorEl` | `HTMLElement` | `undefined` | Any element ref | The element the dropdown is positioned relative to |
| `teleportTo` | `string` | `'body'` | CSS selector | Override teleport target |
| `direction` | `string` | `'auto'` | `'auto'`, `'bottom'`, `'top'`, `'left'`, `'right'` | Preferred opening direction |
| `align` | `string` | `'left'` | `'left'`, `'right'`, `'top'`, `'bottom'` | Secondary cross-axis alignment |

### `KDatePicker` / `KHourPicker` / `KDateTimePicker`
- **Common Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `label` | `string` | `''` | There will be a label. |
| `v-model` | `any` | `undefined` | Primary value binding |
| `v-model:isOpen` | `boolean` | `false` | Controls dropdown visibility |
| `format` | `string` | *Varies* | Display and mask format |
| `showClear` | `boolean` | `false` | Show clear icon in the textbox |
| `placeholder` | `string` | `''` | Placeholder text |
| `disabled` | `boolean` | `false` | Disable interactions |
| `markedDays`| `IMarkedDay[]` | `[]` | Event dots on calendar |
| `definedDays`| `IDefinedDay[]`| `[]` | Styling for specific days |
| `validation` | `'success' \| 'warning' \| 'error' \| null` | `null` | Semantic validation state |
| `validationText`| `string` | `''` | message to display below input |

- **Component Specific Props**:
| Component | Prop | Type | Default | Description |
| --- | --- | --- | --- | --- |
| `KHourPicker` | `step` | `number` | `30` | Minute selection interval |
| `KHourPicker` | `startHour` | `string` | `'00:00'` | Earliest selectable time |
| `KHourPicker` | `endHour` | `string` | `undefined` | Latest selectable time |
| `KDateTimePicker` | `timeFormat` | `string` | `'HH:mm'` | Internal time list format |
| `KDateTimePicker` | `timeStep` | `number` | `30` | Minute selection interval |

### 2.2.2 Form & Input Validation Architecture

Every input component accepts:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `validation` | `'success' \| 'warning' \| 'error' \| null` | `null` | Applies thematic border classes via active preset CSS variables. |
| `validationText` | `string` | `''` | User-facing feedback message displayed immediately below the input. |

**Semantic States**: `null` = neutral, `'success'` = `var(--success-500)`, `'warning'` = `var(--warning-500)`, `'error'` = `var(--danger-500)`.

**Standard Implementation Patterns**:

1. **Reactive Computed Rules (Real-Time)**:
```typescript
const emailValidation = computed(() => {
  if (!email.value) return null
  if (emailRegex.test(email.value)) return 'success'
  return 'error'
})
```

2. **Debounced Asynchronous Validation**:
```typescript
watch(username, (val) => {
  asyncValidation.value = 'warning'
  asyncValidationText.value = `Checking availability...`
  timer = setTimeout(async () => {
    const isTaken = await checkUsername(val)
    asyncValidation.value = isTaken ? 'error' : 'success'
  }, 400)
})
```

---

## 2.3. Data & Advanced Display

### `KDatatable`
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider` | **Required** | Reactive data engine |
| `visibleFields` | `string[]` | `null` | Array of keys to show (null = all) |
| `columnHeaders` | `Record<string, string>` | `{}` | Maps field keys to human-readable labels |
| `columnWidths` | `Record<string, string>` | `{}` | Maps field keys to CSS widths |
| `rowActions` | `IKDatatableAction[]` | `[]` | Per-row action buttons |
| `bulkActions` | `IKDatatableAction[]` | `[]` | Global actions for selected rows. **Automatically enables multi-selection checkboxes** |
| `cellSlots` | `Record<string, any>` | `undefined` | Custom cell slots map |
| `headerSlots` | `Record<string, any>` | `undefined` | Custom header slots map |
| `emptyStateText` | `string` | `'no result'` | Message when dataset is empty |
| `v-model:currentPage` / `currentPage` | `number` | `undefined` | Current page number with two-way sync |
| `v-model:pageSize` / `pageSize` | `number` | `undefined` | Page size number with two-way sync |
| `v-model:filter` / `filter` | `IDataFilter \| null` | `undefined` | Active filter object with two-way sync |
| `v-model:sortList` / `sortList` | `IDataSort[]` | `undefined` | Active sort definitions with two-way sync |
| `v-model:selectedRows` / `selectedRows`| `any[]` | `undefined` | Array of currently selected row objects |
| `v-model:selectAll` / `selectAll` | `boolean` | `undefined` | Header select-all boolean state |

- **Slots**:
| Slot | Scope | Description |
| --- | --- | --- |
| `#cell-[field]` | `{ row: any, value: any }` | Custom cell renderer |
| `#header-[field]`| `{ field: string }` | Custom header renderer |

### `KCalendar`
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `v-model` / `modelValue` | `Date \| string` | `undefined` | Selected date with two-way data binding |
| `view` | `string` | `'month'` | `'month'` or `'week'` |
| `viewCount` | `number` | `1` | Number of months/weeks shown |
| `markedDays` | `IMarkedDay[]` | `[]` | Events/Dots config |
| `definedDays` | `IDefinedDay[]` | `[]` | Styling for specific days |
- **Events**:
| Event | Payload | Description |
| --- | --- | --- |
| `@update:modelValue` | `(date: Date \| string)` | Emitted when selected date changes |
| `@dayClicked` | `(date: Date, marked: IMarkedDay[])` | Emitted when a calendar day is clicked |

### `KGantt`
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider` | **Required** | Resource data source |
| `columns` | `ITreeViewColumn[]`| **Required** | Left-side resource columns |
| `startDate` | `Date \| string` | Now - 15d | Timeline start date (date mode) |
| `endDate` | `Date \| string` | Now + 45d | Timeline end date (date mode) |
| `mode` | `string` | `'date'` | Timeline mode: `'date'` or `'numeric'` |
| `snapTo` | `string` | `'day'` | Drag snapping unit |
| `editable` | `boolean` | `true` | Enables interactive dragging and resizing of tasks |
| `rowActions` | `IKDatatableAction[]` | `[]` | Per-row action buttons |
| `bulkActions` | `IKDatatableAction[]` | `[]` | Global actions for selected rows |
| `loading` | `boolean` | `false` | Manual loading state toggle |
| `v-model:selectedRows` / `selectedRows` | `any[]` | `[]` | Selected resource rows |
| `v-model:task` | `any` | `null` | Selected task |

### `KPagination`
- **Purpose**: Pagination controls. Operates connected to an `ADataProvider` or in standalone mode.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider` | `undefined` | Optional data provider |
| `v-model` / `modelValue` | `number` | `1` | Active page number |
| `v-model:pageSize` / `pageSize` | `number` | `10` | Items per page |
| `totalItems` | `number` | `undefined` | Total record count (required for standalone mode) |
| `maxVisiblePages` | `number` | `10` | Maximum numeric page buttons shown |

### `KDataIterator`
- **Purpose**: Flexible list iterator with support for custom row templates, pagination, and bulk actions.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider` | **Required** | Reactive data engine |
| `rowActions` | `IKDatatableAction[]` | `[]` | Per-row action buttons |
| `bulkActions` | `IKDatatableAction[]` | `[]` | Global actions for selected rows |
| `loading` | `boolean` | `false` | Manual loading state toggle |
| `v-model:search` / `search` | `string` | `''` | Search string with two-way binding |
| `v-model:page` / `v-model:currentPage` | `number` | `1` | Current page with two-way binding |
| `v-model:itemsPerPage` / `v-model:pageSize` | `number` | `10` | Items per page with two-way binding |
| `v-model:selectedRows` / `selectedRows` | `any[]` | `[]` | Selected rows array with two-way binding |

---

## 2.4. Trees & Navigation

### `KTreeView`
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider` | **Required** | Must be a Tree provider |
| `columns` | `ITreeViewColumn[]`| **Required** | Column definitions |
| `treeColumnIndex` | `number` | `0` | Which column gets the expander |
| `idKey` | `string` | `'id'` | Unique ID field |
| `parentKey` | `string` | `'parentId'` | Parent reference field |
| `expandedByDefault`| `boolean` | `false` | Whether branch nodes are expanded by default |
| `v-model:expandedNodes` / `expandedNodes` | `(string \| number)[]` | `[]` | Array of expanded node IDs with two-way binding |
| `rowActions` | `IKDatatableAction[]` | `[]` | Per-row action menu |
| `bulkActions` | `IKDatatableAction[]` | `[]` | Global actions for selected rows |
| `loading` | `boolean` | `false` | Manual loading state toggle |
| `multiSelect` | `boolean` | `false` | Enable node checkboxes |
- **Slots**:
| Slot | Scope | Description |
| --- | --- | --- |
| `#cell-[field]` | `{ row: any, field: string, value: any }` | Custom cell renderer for a column |
| `#header-[field]` | `{ field: string }` | Custom header renderer for a column |

### `KTree`
- **Purpose**: Hierarchical data display with toggle and search support.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider` | **Required** | Must be a tree-capable provider |
| `labelField` | `string` | `'name'` | Field to display as label |
| `iconField` | `string` | `'icon'` | Field for node icon name |
| `multiSelect` | `boolean` | `false` | Enable node checkboxes |
| `selectable` | `boolean` | `false` | Enable node clicking for selection |
| `v-model` / `v-model:selectedNode` | `any` | `null` | Selected node with two-way binding |
| `v-model:expandedNodes` / `expandedNodes` | `(string \| number)[]` | `[]` | Array of expanded node IDs with two-way binding |
| `v-model:searchtext` / `searchtext` | `string` | `''` | Live filtering search text with two-way binding |
- **Slots**:
| Slot | Scope | Description |
| --- | --- | --- |
| `#item` | `{ node: ITreeNode, data: any }` | Custom content for EACH node |

### `KTreePicker`
- **Purpose**: Dropdown component containing a searchable `KTree`.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `label` | `string` | `''` | There will be a label. |
| `v-model` | `any` | `null` | Selected node(s) |
| `dataProvider` | `ADataProvider` | **Required** | Tree data provider |
| `labelField` | `string` | **Required** | Field to display as label |
| `valueField` | `string` | `null` | Optional. Field to bind v-model with (primitive). Falls back to `idKey`. |
| `placeholder` | `string` | `'Select...'` | Input placeholder text |
| `multiSelect` | `boolean` | `false` | Enable node checkboxes |
| `searchbox` | `boolean` | `false` | Enable live search |
| `validation` | `'success' \| 'warning' \| 'error' \| null` | `null` | Semantic validation state |
| `validationText`| `string` | `''` | message to display below the picker |

### `KHourSelect`
- **Purpose**: Scrollable time-slot picker (non-dropdown, inline list).
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `v-model` | `string` | `''` | Selected time value |
| `step` | `number` | `30` | Minute interval between time slots |
| `format` | `string` | `'HH:mm'` | Display format. Tokens: `HH` (24h), `hh` (12h), `mm` (minutes), `A` (AM/PM) |
| `startHour` | `string` | `'00:00'` | Earliest time slot |
| `endHour` | `string` | `undefined` | Latest time slot |

### `KContextMenu`
- **Purpose**: Right-click popup actions positioned at specific coordinates.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `v-model:isOpen` | `boolean` | `false` | Controls the visibility of the context menu |
| `x` | `number` | `0` | The horizontal coordinate (clientX) where the menu should open |
| `y` | `number` | `0` | The vertical coordinate (clientY) where the menu should open |
| `teleportTo` | `string` | `undefined` | Target element for dropdown teleportation |
- **Keyboard Navigation**: `ArrowDown` / `ArrowUp` roving focus, `Escape` / `Tab` dismisses.

---

## 2.5. Feedback & Utilities

### `KIcon`
- **Props**: `iconname` (Required), `width`, `height`, `rotate`.
- **Available Icons**: `'close'`, `'search'`, `'chevron'`, `'calendar'`, `'folder'`, `'file'`, `'home'`, `'arrow-left'`, `'arrow-right'`, `'arrow-up'`, `'arrow-down'`, `'plus'`, `'minus'`, `'multiply'`, `'divide'`, `'info'`, `'mail'`, `'type'`, `'hash'`, `'user'`, `'check'`, `'settings'`, `'trash'`, `'edit'`, `'menu'`, `'more-vertical'`, `'warning'`, `'eye'`, `'eye-off'`, `'logout'`, `'refresh'`, `'download'`, `'upload'`, `'link'`, `'bell'`, `'phone'`, `'message-square'`, `'star'`, `'heart'`, `'shopping-bag'`, `'share'`, `'lock'`, `'map-pin'`, `'copy'`, `'external-link'`, `'clock'`, `'camera'`, `'image'`.
- **Styling**: Icons inherit color from `currentColor`. For secondary layers, define `--icon-secondary` CSS variable.

### `KAlert`
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `v-model` / `modelValue` | `boolean` | `true` | Controls alert visibility with two-way data binding |
| `type` | `'info' \| 'success' \| 'warning' \| 'danger'` | `'info'` | Semantic color variant and default icon |
| `title` | `string` | `undefined` | Optional title header |
| `dismissible` | `boolean` | `false` | When true, renders a dismiss button |
| `icon` | `string` | `undefined` | Custom icon name overriding default type icon |
| `hideIcon` | `boolean` | `false` | When true, suppresses leading icon |
- **Events**: `@update:modelValue`, `@dismiss`
- **Slots**: `default` (alert body content).
- **Example**:
  ```pug
  KAlert(v-model="showAlert" type="warning" title="Warning" :dismissible="true")
    span Your session is about to expire.
  ```

### `KToast`
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `v-model` | `boolean` | `false` | Controls visibility |
| `text` | `string` | `''` | Message content |
| `title` | `string` | `''` | Optional header/title |
| `timeout` | `number` | `3000` | Auto-hide delay (ms). 0 to disable. |
| `teleport` | `boolean` | `false` | Teleport to body (fixed top-right) |
| `type` | `string` | `'info'` | `'primary'`, `'success'`, `'warning'`, `'danger'`, `'info'`, `'error'`, `'default'` |
| `pauseOnHover` | `boolean` | `true` | Pauses the auto-dismiss timer while hovered |

### Global Notification Queue (`useToast()`)
```ts
const toast = useToast()

toast.success('Record created!')
toast.error('Failed to update')
toast.warning('Check connection')
toast.info('New message received')

toast.show('Custom Alert', {
  title: 'Network Sync',
  position: 'bottom-right', // 'top-right' | 'top-left' | 'top-center' | 'bottom-right' | 'bottom-left' | 'bottom-center'
  duration: 4000,
  pauseOnHover: true,
  onClose: () => console.log('Closed')
})

toast.dismiss(id)
toast.clear()
toast.clear('top-right')
```
- **Auto-Mounting**: `KToastContainer` is mounted automatically to `document.body` by `@katlux/toolkit`.

### `KBulkActions`
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `bulkActions` | `IKDatatableAction[]` | **Required** | Defined actions |
| `selectedRows` | `any[]` | **Required** | Current selection array |
| `selectAll` | `boolean` | `false` | Global selection state |

---

## 2.6. Customizing with Scoped Slots (Pug Examples)

### `KTree` Item Customization
```pug
KTree(:dataProvider="myProvider")
  template(#item="{ data, node }")
    KGrid(align="center")
      KIcon(:iconname="data.type === 'folder' ? 'folder' : 'file'")
      span {{ data.name }}
      span.badge(v-if="node.hasChildren") {{ node.depth }}
```

### `KDatatable` Cell Customization
```pug
KDatatable(:dataProvider="myProvider" :visibleFields="['id', 'status']")
  template(#cell-id="{ value }")
    span(style="color: red") # {{ value }}
  
  template(#cell-status="{ row, value }")
    KIcon(:iconname="value === 'success' ? 'check' : 'close'")
    span {{ value }}
```

---

## 2.7. eCommerce Block Components (`@katlux/block-ecommerce`)

### `KProductList`
- **Purpose**: Paginated, responsive product catalog display supporting grid and list layouts.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider` | **Required** | Reactive data provider delivering product items |
| `layout` | `'grid' \| 'list'` | `'grid'` | Display mode: grid or list |
| `gridColumns` | `number \| string` | `4` | Number of columns in grid layout |
| `gap` | `string` | `'1rem'` | CSS gap between product cards |
| `rowActions` | `KProductRowAction[]`| `[]` | Action buttons (e.g. Add to Cart, Quick View) |
| `v-model:currentPage` / `currentPage` | `number` | `undefined` | Active page with two-way binding |
| `v-model:pageSize` / `pageSize` | `number` | `undefined` | Page size with two-way binding |
- **Slots**:
| Slot | Scope | Description |
| --- | --- | --- |
| `#default` | `{ item: KProductItemData, index: number }` | Custom card template |
| `#loading` | `{ loading: boolean }` | Custom loading skeleton state |
| `#empty` | None | Custom empty results view |

---

## 2.8. Chart Block Components (`@katlux/block-charts`)

Pre-built, responsive SVG charting components supporting animation, zoom, pan, tooltips, legends, and direct data provider integration.

> [!IMPORTANT]
> **Full Dataset Plotting**: To render the entire unpaginated dataset, configure `pageSize: -1` on the DataProvider, OR use client-side DataProviders (`CFlatClientDataProvider`) loaded with complete rows.

### `KLineChart`
- **Purpose**: Interactive multi-series line chart with optional smooth curves, markers, tooltips, and wheel navigation.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider \| any[]` | `undefined` | Data provider or raw array of data points |
| `xField` | `string` | `'x'` | Key for horizontal X-axis values |
| `yField` | `string` | `'y'` | Key for vertical Y-axis values |
| `seriesField` | `string` | `undefined` | Key for multi-series grouping |
| `animated` | `boolean` | `true` | Enables path entrance animations |
| `zoomable` | `boolean` | `true` | Enables drag-box and interactive zooming |
| `wheelNavigation` | `boolean` | `true` | Enables scroll-wheel zooming and panning |
| `colors` | `string[]` | `undefined` | Array of theme color hex/CSS codes |
| `showLegend` | `boolean` | `true` | Displays color-coded legend |
| `xAxisTitle` | `string` | `undefined` | Label displayed on X axis |
| `yAxisTitle` | `string` | `undefined` | Label displayed on Y axis |

### `KAreaChart`
- **Purpose**: Area chart displaying volume/trends beneath lines with stacked and unstacked modes.
- **Props**: Same as `KLineChart` plus:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `stacked` | `boolean` | `false` | When true, stacks series areas cumulatively |

### `KBarChart`
- **Purpose**: Versatile bar chart supporting simple, clustered, stacked, vertical, and horizontal orientations.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider \| any[]` | `undefined` | Data source |
| `categoryField` | `string` | `'category'` | Key for categorical axis labels |
| `valueField` | `string` | `'value'` | Key for numeric bar lengths |
| `groupField` | `string` | `undefined` | Key for clustering or stacking subgroups |
| `orientation` | `'vertical' \| 'horizontal'` | `'vertical'` | Bar orientation direction |
| `mode` | `'simple' \| 'clustered' \| 'stacked'` | `'simple'` | Grouping display mode |
| `showLegend` | `boolean` | `true` | Displays legend |

### `KPieChart`
- **Purpose**: Pie and donut chart with animated arcs, slice highlights, percentages, and legend.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider \| any[]` | `undefined` | Data source |
| `labelField` | `string` | `'label'` | Slice category label key |
| `valueField` | `string` | `'value'` | Numeric slice magnitude key |
| `donut` | `boolean` | `false` | When true, renders with an inner cutout ring |

### `KScatterChart`
- **Purpose**: Scatter and bubble chart plotting multi-dimensional coordinates with variable bubble sizes.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider \| any[]` | `undefined` | Data source |
| `xField` | `string` | `'x'` | Horizontal coordinate key |
| `yField` | `string` | `'y'` | Vertical coordinate key |
| `seriesField` | `string` | `undefined` | Series group key |
| `sizeField` | `string` | `undefined` | Optional bubble diameter scale key |

### `KHeatMap`
- **Purpose**: Two-dimensional matrix heat grid visualizing values with continuous color gradients.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider \| any[]` | `undefined` | Data source |
| `rowField` | `string` | `'row'` | Vertical matrix row key |
| `columnField` | `string` | `'column'` | Horizontal matrix column key |
| `valueField` | `string` | `'value'` | Numeric matrix cell value key |
| `colorLow` | `string` | `undefined` | Minimum intensity gradient color |
| `colorHigh` | `string` | `undefined` | Maximum intensity gradient color |
| `showLegend` | `boolean` | `true` | Gradient legend bar |

- **Example Chart Usage (Pug)**:
```pug
KLineChart(
  :dataProvider="salesProvider"
  xField="date"
  yField="revenue"
  seriesField="channel"
  :animated="true"
  :zoomable="true"
)
```

---

## 2.9. Directives Reference

### `v-click-outside`
- **Purpose**: Detects click events outside the host element. Supports standalone function callbacks and options objects with `extraInside` exceptions.
- **Usage (Pug)**:
```pug
// Simple callback
div(v-click-outside="closeDropdown")

// With extra inside exclusion (e.g., trigger button)
div(v-click-outside="{ handler: closeDropdown, extraInside: '#open-btn' }")
```

### Form Validation Directives & Semantic Classes
- Form components automatically apply semantic class names matching validation state:
  - `is-success`: Border and focus rings use `var(--success-500)`.
  - `is-warning`: Border and focus rings use `var(--warning-500)`.
  - `is-error`: Border and focus rings use `var(--danger-500)`.
