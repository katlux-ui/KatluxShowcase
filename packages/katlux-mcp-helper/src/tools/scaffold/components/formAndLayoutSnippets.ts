import type { SnippetBuilder } from './types.js'

/** Scaffold snippet builders for form inputs, modals, tabs, buttons, and panels. */
export const formAndLayoutSnippets: Record<string, SnippetBuilder> = {
	KCombobox: (variant = 'default', density = 'minimal') => {
		if (variant === 'remote-search') {
			if (density === 'minimal') {
				return {
					templatePug: `KCombobox(
  v-model="selectedItem"
  label="Search Items"
  placeholder="Type to search..."
  :dataProvider="comboboxProvider"
)`,
					templateHtml: `<KCombobox
  v-model="selectedItem"
  label="Search Items"
  placeholder="Type to search..."
  :dataProvider="comboboxProvider"
/>`,
					script: `import { ref } from 'vue'

const selectedItem = ref<Record<string, unknown> | null>(null)

const comboboxProvider = new CAPIFlatServerDataProvider({
  url: '/api/items/search',
  pageSize: 10
})`
				}
			}

			return {
				templatePug: `KCombobox(
  v-model="selectedItem"
  label="Search Items"
  placeholder="Type to search..."
  :dataProvider="comboboxProvider"
  labelField="name"
  closeOnSelect
)`,
				templateHtml: `<KCombobox
  v-model="selectedItem"
  label="Search Items"
  placeholder="Type to search..."
  :dataProvider="comboboxProvider"
  labelField="name"
  closeOnSelect
/>`,
				script: `import { ref } from 'vue'
import { CAPIFlatServerDataProvider } from '@katlux/providers'

const selectedItem = ref<Record<string, unknown> | null>(null)

const comboboxProvider = new CAPIFlatServerDataProvider({
  url: '/api/items/search',
  pageSize: 10
})`
			}
		}

		if (density === 'minimal') {
			return {
				templatePug: `KCombobox(
  v-model="selectedValue"
  label="Select Option"
  labelField="label"
  valueField="value"
  :dataProvider="comboboxProvider"
)`,
				templateHtml: `<KCombobox
  v-model="selectedValue"
  label="Select Option"
  labelField="label"
  valueField="value"
  :dataProvider="comboboxProvider"
/>`,
				script: `import { ref } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'

const selectedValue = ref('')

const comboboxProvider = new CFlatClientDataProvider({
  dataset: [
    { label: 'Option A', value: 'a' },
    { label: 'Option B', value: 'b' }
  ]
})`
			}
		}

		return {
			templatePug: `KCombobox(
  v-model="selectedValue"
  label="Select Option"
  placeholder="Choose an item..."
  labelField="label"
  valueField="value"
  :dataProvider="comboboxProvider"
)`,
			templateHtml: `<KCombobox
  v-model="selectedValue"
  label="Select Option"
  placeholder="Choose an item..."
  labelField="label"
  valueField="value"
  :dataProvider="comboboxProvider"
/>`,
			script: `import { ref } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'

interface SelectOption {
  label: string
  value: string | number
}

const selectedValue = ref<string | number>('')

const comboboxProvider = new CFlatClientDataProvider<SelectOption>({
  dataset: [
    { label: 'Option A', value: 'a' },
    { label: 'Option B', value: 'b' },
    { label: 'Option C', value: 'c' }
  ]
})`
		}
	},

	KModal: (_variant = 'default', density = 'minimal') => {
		if (density === 'minimal') {
			return {
				templatePug: `KModal(modalId="item-modal" :opened="isModalOpen" :closeModal="closeModal")
  p Modal body content`,
				templateHtml: `<KModal modalId="item-modal" :opened="isModalOpen" :closeModal="closeModal">
  <p>Modal body content</p>
</KModal>`,
				script: `import { ref } from 'vue'

const isModalOpen = ref(false)
const closeModal = () => { isModalOpen.value = false }`
			}
		}

		return {
			templatePug: `KModal(
  modalId="item-modal"
  :opened="isModalOpen"
  :closeOnOutsideClick="true"
  :closeModal="closeModal"
)
  template(#header)
    h3.modal-title Item Details
  template(#content)
    p Modal body content goes here.
  template(#footer)
    KGrid(direction="row" justify="end" gap="0.75rem")
      KButton(type="secondary" @click="closeModal") Cancel
      KButton(type="primary" @click="handleConfirm") Confirm`,
			templateHtml: `<KModal
  modalId="item-modal"
  :opened="isModalOpen"
  :closeOnOutsideClick="true"
  :closeModal="closeModal"
>
  <template #header>
    <h3 class="modal-title">Item Details</h3>
  </template>
  <template #content>
    <p>Modal body content goes here.</p>
  </template>
  <template #footer>
    <KGrid direction="row" justify="end" gap="0.75rem">
      <KButton type="secondary" @click="closeModal">Cancel</KButton>
      <KButton type="primary" @click="handleConfirm">Confirm</KButton>
    </KGrid>
  </template>
</KModal>`,
			script: `import { ref } from 'vue'

const isModalOpen = ref<boolean>(false)

function openModal(): void {
  isModalOpen.value = true
}

function closeModal(): void {
  isModalOpen.value = false
}

function handleConfirm(): void {
  isModalOpen.value = false
}`
		}
	},

	KDatePicker: (variant = 'default', density = 'minimal') => {
		if (variant === 'range-mode') {
			if (density === 'minimal') {
				return {
					templatePug: `KGrid(direction="row" gap="1rem" align="center")
  KDatePicker(v-model="startDate" label="Start Date")
  KDatePicker(v-model="endDate" label="End Date")`,
					templateHtml: `<KGrid direction="row" gap="1rem" align="center">
  <KDatePicker v-model="startDate" label="Start Date" />
  <KDatePicker v-model="endDate" label="End Date" />
</KGrid>`,
					script: `import { ref } from 'vue'

const startDate = ref('')
const endDate = ref('')`
				}
			}

			return {
				templatePug: `KGrid(direction="row" gap="1rem" align="center")
  KDatePicker(
    v-model="startDate"
    label="Start Date"
    placeholder="YYYY-MM-DD"
    format="####-##-##"
    :showClear="true"
  )
  KDatePicker(
    v-model="endDate"
    label="End Date"
    placeholder="YYYY-MM-DD"
    format="####-##-##"
    :showClear="true"
  )`,
				templateHtml: `<KGrid direction="row" gap="1rem" align="center">
  <KDatePicker
    v-model="startDate"
    label="Start Date"
    placeholder="YYYY-MM-DD"
    format="####-##-##"
    :showClear="true"
  />
  <KDatePicker
    v-model="endDate"
    label="End Date"
    placeholder="YYYY-MM-DD"
    format="####-##-##"
    :showClear="true"
  />
</KGrid>`,
				script: `import { ref } from 'vue'

const startDate = ref<string>('')
const endDate = ref<string>('')`
			}
		}

		if (density === 'minimal') {
			return {
				templatePug: `KDatePicker(v-model="selectedDate" label="Select Date")`,
				templateHtml: `<KDatePicker v-model="selectedDate" label="Select Date" />`,
				script: `import { ref } from 'vue'

const selectedDate = ref('')`
			}
		}

		return {
			templatePug: `KDatePicker(
  v-model="selectedDate"
  label="Select Date"
  placeholder="YYYY-MM-DD"
  format="####-##-##"
  :showClear="true"
)`,
			templateHtml: `<KDatePicker
  v-model="selectedDate"
  label="Select Date"
  placeholder="YYYY-MM-DD"
  format="####-##-##"
  :showClear="true"
/>`,
			script: `import { ref } from 'vue'

const selectedDate = ref<string>('')`
		}
	},

	KTabs: (_variant = 'default', density = 'minimal') => {
		if (density === 'minimal') {
			return {
				templatePug: `KTabs
  KTabItem(title="Tab 1")
    p Content 1
  KTabItem(title="Tab 2")
    p Content 2`,
				templateHtml: `<KTabs>
  <KTabItem title="Tab 1">
    <p>Content 1</p>
  </KTabItem>
  <KTabItem title="Tab 2">
    <p>Content 2</p>
  </KTabItem>
</KTabs>`,
				script: ''
			}
		}

		return {
			templatePug: `KTabs
  KTabItem(title="Overview" :isOpen="true")
    p Overview tab panel content.
  KTabItem(title="Details")
    p Detailed metrics and settings.
  KTabItem(title="History")
    p Activity log and audit trail.`,
			templateHtml: `<KTabs>
  <KTabItem title="Overview" :isOpen="true">
    <p>Overview tab panel content.</p>
  </KTabItem>
  <KTabItem title="Details">
    <p>Detailed metrics and settings.</p>
  </KTabItem>
  <KTabItem title="History">
    <p>Activity log and audit trail.</p>
  </KTabItem>
</KTabs>`,
			script: `// KTabs manages active tab indexing internally via slot distribution`
		}
	},

	KButton: (_variant = 'default', density = 'minimal') => {
		if (density === 'minimal') {
			return {
				templatePug: `KButton(type="primary" @click="handleClick") Save`,
				templateHtml: `<KButton type="primary" @click="handleClick">Save</KButton>`,
				script: `function handleClick(): void {}`
			}
		}

		return {
			templatePug: `KButton(
  type="primary"
  icon="check"
  :loading="isLoading"
  @click="handleClick"
) Save Changes`,
			templateHtml: `<KButton
  type="primary"
  icon="check"
  :loading="isLoading"
  @click="handleClick"
>Save Changes</KButton>`,
			script: `import { ref } from 'vue'

const isLoading = ref<boolean>(false)

function handleClick(): void {
  isLoading.value = true
  setTimeout(() => {
    isLoading.value = false
  }, 1000)
}`
		}
	},

	KPanel: (_variant = 'default', density = 'minimal') => {
		if (density === 'minimal') {
			return {
				templatePug: `KPanel(title="Panel Title")
  p Panel content goes here.`,
				templateHtml: `<KPanel title="Panel Title">
  <p>Panel content goes here.</p>
</KPanel>`,
				script: ''
			}
		}

		return {
			templatePug: `KPanel(title="Card Header")
  template(#header)
    KGrid(direction="row" justify="space-between" align="center")
      h3.panel-title Dashboard Insights
      KButton(size="small" type="primary" icon="refresh") Refresh
  p Panel content and analytics metrics.`,
			templateHtml: `<KPanel title="Card Header">
  <template #header>
    <KGrid direction="row" justify="space-between" align="center">
      <h3 class="panel-title">Dashboard Insights</h3>
      <KButton size="small" type="primary" icon="refresh">Refresh</KButton>
    </KGrid>
  </template>
  <p>Panel content and analytics metrics.</p>
</KPanel>`,
			script: `// KPanel provides styled card framing and header/footer slot hooks`
		}
	}
}

