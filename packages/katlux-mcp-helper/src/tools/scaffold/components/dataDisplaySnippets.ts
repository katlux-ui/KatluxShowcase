import type { SnippetBuilder } from './types.js'

/** Scaffold snippet builders for data-display and tree/schedule components. */
export const dataDisplaySnippets: Record<string, SnippetBuilder> = {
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
	}
}

