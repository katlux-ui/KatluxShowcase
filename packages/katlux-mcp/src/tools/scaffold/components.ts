import { z } from 'zod'
import type { IScaffoldComponentOptions, ScaffoldDensity, IMcpToolResult } from '../../types.js'
import componentsData from '../../data/components.manifest.json' with { type: 'json' }

export const scaffoldComponentSchema = {
	component: z
		.string()
		.min(1)
		.describe("Component name, e.g. 'KDatatable', 'KCombobox', 'KModal', 'KGantt', 'KDatePicker', 'KTabs', 'KButton'"),
	variant: z
		.string()
		.optional()
		.describe("Optional pattern variant, e.g. 'default', 'virtual', 'remote-search', 'range-mode', 'custom-cells'"),
	format: z
		.enum(['pug', 'html'])
		.optional()
		.default('pug')
		.describe("Template syntax: 'pug' (default) or 'html'"),
	density: z
		.enum(['minimal', 'full'])
		.optional()
		.default('minimal')
		.describe("Scaffolding density mode: 'minimal' (default, compact compile-safe code omitting redundant defaults and empty stubs) or 'full' (complete starter boilerplate with handlers, slots, and footers)")
}

interface ComponentSnippetDef {
	templatePug: string
	templateHtml: string
	script: string
}

type SnippetBuilder = (variant?: string, density?: ScaffoldDensity) => ComponentSnippetDef

const snippetBuilders: Record<string, SnippetBuilder> = {
	KDatatable: (variant = 'default', density = 'minimal') => {
		if (variant === 'virtual') {
			if (density === 'minimal') {
				return {
					templatePug: `KDatatable(
  :dataProvider="dataProvider"
  :visibleFields="['id', 'name', 'status']"
  :virtualScroll="true"
  :itemHeight="40"
)`,
					templateHtml: `<KDatatable
  :dataProvider="dataProvider"
  :visibleFields="['id', 'name', 'status']"
  :virtualScroll="true"
  :itemHeight="40"
/>`,
					script: `const dataProvider = new CAPIFlatServerDataProvider({
  url: '/api/items',
  pageSize: 50
})`
				}
			}

			return {
				templatePug: `KDatatable(
  :dataProvider="dataProvider"
  :visibleFields="visibleFields"
  :columnHeaders="columnHeaders"
  :virtualScroll="true"
  :itemHeight="40"
  :viewportHeight="500"
)`,
				templateHtml: `<KDatatable
  :dataProvider="dataProvider"
  :visibleFields="visibleFields"
  :columnHeaders="columnHeaders"
  :virtualScroll="true"
  :itemHeight="40"
  :viewportHeight="500"
/>`,
				script: `import { CAPIFlatServerDataProvider } from '@katlux/providers'

const dataProvider = new CAPIFlatServerDataProvider({
  url: '/api/items',
  pageSize: 50
})

const visibleFields: string[] = ['id', 'name', 'status', 'createdAt']
const columnHeaders: Record<string, string> = {
  id: 'ID',
  name: 'Name',
  status: 'Status',
  createdAt: 'Created'
}`
			}
		}

		if (variant === 'custom-cells') {
			if (density === 'minimal') {
				return {
					templatePug: `KDatatable(
  :dataProvider="dataProvider"
  :visibleFields="['id', 'name', 'status']"
)
  template(#cell-status="{ value }")
    span.badge {{ value }}`,
					templateHtml: `<KDatatable
  :dataProvider="dataProvider"
  :visibleFields="['id', 'name', 'status']"
>
  <template #cell-status="{ value }">
    <span class="badge">{{ value }}</span>
  </template>
</KDatatable>`,
					script: `const dataProvider = new CAPIFlatServerDataProvider({
  url: '/api/items',
  pageSize: 15
})`
				}
			}

			return {
				templatePug: `KDatatable(
  :dataProvider="dataProvider"
  :visibleFields="visibleFields"
  :columnHeaders="columnHeaders"
  :rowActions="rowActions"
)
  template(#cell-status="{ value }")
    span.badge {{ value }}
  template(#cell-actions="{ row }")
    KButton(size="small" type="primary" @click="handleEdit(row)") Edit`,
				templateHtml: `<KDatatable
  :dataProvider="dataProvider"
  :visibleFields="visibleFields"
  :columnHeaders="columnHeaders"
  :rowActions="rowActions"
>
  <template #cell-status="{ value }">
    <span class="badge">{{ value }}</span>
  </template>
  <template #cell-actions="{ row }">
    <KButton size="small" type="primary" @click="handleEdit(row)">Edit</KButton>
  </template>
</KDatatable>`,
				script: `import { CAPIFlatServerDataProvider, type IKDatatableAction } from '@katlux/providers'

interface ItemRecord {
  id: string | number
  name: string
  status: string
}

const dataProvider = new CAPIFlatServerDataProvider({
  url: '/api/items',
  pageSize: 15
})

const visibleFields: string[] = ['id', 'name', 'status', 'actions']
const columnHeaders: Record<string, string> = {
  id: 'ID',
  name: 'Name',
  status: 'Status',
  actions: 'Actions'
}

const rowActions: IKDatatableAction[] = [
  { label: 'Edit', icon: 'edit', action: (row: Record<string, unknown>) => handleEdit(row as unknown as ItemRecord) }
]

function handleEdit(row: ItemRecord): void {
  console.log('Editing row:', row.id)
}`
			}
		}

		if (density === 'minimal') {
			return {
				templatePug: `KDatatable(
  :dataProvider="dataProvider"
  :visibleFields="['id', 'name', 'status']"
)`,
				templateHtml: `<KDatatable
  :dataProvider="dataProvider"
  :visibleFields="['id', 'name', 'status']"
/>`,
				script: `const dataProvider = new CAPIFlatServerDataProvider({
  url: '/api/items'
})`
			}
		}

		return {
			templatePug: `KDatatable(
  :dataProvider="dataProvider"
  :visibleFields="visibleFields"
  :columnHeaders="columnHeaders"
  :rowActions="rowActions"
)`,
			templateHtml: `<KDatatable
  :dataProvider="dataProvider"
  :visibleFields="visibleFields"
  :columnHeaders="columnHeaders"
  :rowActions="rowActions"
/>`,
			script: `import { CAPIFlatServerDataProvider, type IKDatatableAction } from '@katlux/providers'

const dataProvider = new CAPIFlatServerDataProvider({
  url: '/api/items',
  pageSize: 15
})

const visibleFields: string[] = ['id', 'name', 'createdAt']
const columnHeaders: Record<string, string> = {
  id: 'ID',
  name: 'Name',
  createdAt: 'Created At'
}

const rowActions: IKDatatableAction[] = [
  { label: 'View', icon: 'eye', action: (row: Record<string, unknown>) => console.log('View', row) }
]`
		}
	},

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

	KGantt: (variant = 'default', density = 'minimal') => {
		const isVirtual = variant === 'virtual'
		if (density === 'minimal') {
			const virtualProp = isVirtual ? '\n  :virtualScroll="true"' : ''
			return {
				templatePug: `KGantt(
  :dataProvider="ganttProvider"
  :columns="columns"${virtualProp}
)`,
				templateHtml: `<KGantt
  :dataProvider="ganttProvider"
  :columns="columns"${virtualProp}
/>`,
				script: `const ganttProvider = new CTreeClientDataProvider({
  idKey: 'id',
  parentIdKey: 'parentId'
})

const columns = [
  { field: 'name', label: 'Task Name', width: '220px' }
]`
			}
		}

		return {
			templatePug: `KGantt(
  :dataProvider="ganttProvider"
  :columns="columns"
  :mode="ganttMode"
  :virtualScroll="${isVirtual}"
  @task-click="handleTaskClick"
)`,
			templateHtml: `<KGantt
  :dataProvider="ganttProvider"
  :columns="columns"
  :mode="ganttMode"
  :virtualScroll="${isVirtual}"
  @task-click="handleTaskClick"
/>`,
			script: `import { ref } from 'vue'
import { CTreeClientDataProvider, type ITreeNode } from '@katlux/providers'

const ganttMode = ref<'day' | 'week' | 'month'>('month')

const ganttProvider = new CTreeClientDataProvider({
  idKey: 'id',
  parentIdKey: 'parentId'
})

const columns = [
  { field: 'name', label: 'Task Name', width: '220px' },
  { field: 'progress', label: 'Progress', width: '100px' }
]

function handleTaskClick(event: { task: Record<string, unknown>; row: ITreeNode }): void {
  console.log('Task clicked:', event.task)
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

	KTree: (variant = 'default', density = 'minimal') => {
		const isVirtual = variant === 'virtual'
		if (density === 'minimal') {
			const virtualProp = isVirtual ? '\n  :virtualScroll="true"' : ''
			return {
				templatePug: `KTree(
  :dataProvider="treeProvider"
  :selectable="true"${virtualProp}
)`,
				templateHtml: `<KTree
  :dataProvider="treeProvider"
  :selectable="true"${virtualProp}
/>`,
				script: `const treeProvider = new CTreeClientDataProvider({
  idKey: 'id',
  parentIdKey: 'parentId'
})`
			}
		}

		return {
			templatePug: `KTree(
  :dataProvider="treeProvider"
  :selectable="true"
  :virtualScroll="${isVirtual}"
  @select="handleSelect"
)`,
			templateHtml: `<KTree
  :dataProvider="treeProvider"
  :selectable="true"
  :virtualScroll="${isVirtual}"
  @select="handleSelect"
/>`,
			script: `import { CTreeClientDataProvider, type ITreeNode } from '@katlux/providers'

const treeProvider = new CTreeClientDataProvider({
  idKey: 'id',
  parentIdKey: 'parentId'
})

function handleSelect(node: ITreeNode): void {
  console.log('Selected tree node:', node)
}`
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

	KBulkActions: (_variant = 'default', density = 'minimal') => {
		if (density === 'minimal') {
			return {
				templatePug: `KBulkActions(
  :bulkActions="bulkActions"
  :selectedRows="selectedRows"
  :selectAll="selectAll"
)`,
				templateHtml: `<KBulkActions
  :bulkActions="bulkActions"
  :selectedRows="selectedRows"
  :selectAll="selectAll"
/>`,
				script: `import { ref } from 'vue'

const selectedRows = ref<Record<string, unknown>[]>([])
const selectAll = ref(false)

const bulkActions: IKDatatableAction[] = [
  {
    label: 'Delete',
    icon: 'trash',
    type: 'danger',
    action: (rows: Record<string, unknown>[], isAllSelected?: boolean, filter?: IDataFilter | null) => {
      if (isAllSelected) {
        console.log('Bulk delete for entire dataset query', filter)
      } else {
        console.log('Bulk delete for selected rows', rows)
      }
    }
  }
]`
			}
		}

		return {
			templatePug: `KBulkActions(
  :bulkActions="bulkActions"
  :selectedRows="selectedRows"
  :selectAll="selectAll"
)`,
			templateHtml: `<KBulkActions
  :bulkActions="bulkActions"
  :selectedRows="selectedRows"
  :selectAll="selectAll"
/>`,
			script: `import { ref } from 'vue'
import type { IKDatatableAction, IDataFilter } from '@katlux/providers'

interface RowItem {
  id: string | number
  name: string
}

const selectedRows = ref<RowItem[]>([])
const selectAll = ref<boolean>(false)

const bulkActions: IKDatatableAction[] = [
  {
    label: 'Export',
    icon: 'download',
    type: 'primary',
    action: (rows: RowItem[], isAllSelected?: boolean, filter?: IDataFilter | null) => {
      if (isAllSelected) {
        console.log('Exporting all matching query filter', filter)
      } else {
        console.log('Exporting selected items', rows.length)
      }
    }
  },
  {
    label: 'Delete',
    icon: 'trash',
    type: 'danger',
    action: (rows: RowItem[], isAllSelected?: boolean, filter?: IDataFilter | null) => {
      if (isAllSelected) {
        console.log('Deleting all matching query filter', filter)
      } else {
        console.log('Deleting selected items', rows.length)
      }
    }
  }
]`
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

export function handleScaffoldComponent(args: IScaffoldComponentOptions): IMcpToolResult {
	const rawName = args.component.trim()
	const compName = rawName.startsWith('K') ? rawName : `K${rawName}`
	const format = args.format || 'pug'
	const variant = args.variant || 'default'
	const density = args.density || 'minimal'

	// If tailored builder exists, use it
	const builder = snippetBuilders[compName]
	if (builder) {
		const snippet = builder(variant, density)
		const template = format === 'pug' ? `<template lang="pug">\n${snippet.templatePug}\n</template>` : `<template>\n${snippet.templateHtml}\n</template>`
		const script = snippet.script ? `\n\n<script setup lang="ts">\n${snippet.script}\n</script>` : ''

		return {
			content: [
				{
					type: 'text' as const,
					text: `${template}${script}`
				}
			]
		}
	}

	// Dynamic fallback from components.manifest.json
	const manifest = componentsData as Record<string, { name: string; example?: string; props?: Array<{ name: string; type: string }> }>
	const matchKey = Object.keys(manifest).find(k => k.toLowerCase() === compName.toLowerCase())
	if (matchKey && manifest[matchKey]) {
		const entry = manifest[matchKey]
		const example = entry.example || `${entry.name}`
		const template = format === 'pug' ? `<template lang="pug">\n${example}\n</template>` : `<template>\n<${entry.name} />\n</template>`
		const script = density === 'minimal'
			? ''
			: `\n\n<script setup lang="ts">\n// Scaffolded snippet for ${entry.name}\n</script>`

		return {
			content: [
				{
					type: 'text' as const,
					text: `${template}${script}`
				}
			]
		}
	}

	return {
		isError: true,
		content: [
			{
				type: 'text' as const,
				text: `Component '${rawName}' not recognized. Available components include: KDatatable, KCombobox, KModal, KGantt, KDatePicker, KTabs, KTree, KButton, KBulkActions, KPanel.`
			}
		]
	}
}
