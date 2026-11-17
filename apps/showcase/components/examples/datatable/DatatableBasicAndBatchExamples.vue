<template lang="pug">
ShowcaseViewer(title="Datatable with client side data provider and name&email filter")
	template(#showcase)
		p.description Demonstrates filtering, row actions, and bulk actions. Providing #[code :bulkActions] automatically renders multi-selection checkboxes on each row and a header select-all checkbox.
		KGrid(direction="column")
			KGrid(align="center")
				KTextbox(v-model="name" placeholder="Name search..." showClear)
				KTextbox(v-model="email" placeholder="Email search..." showClear)
				KCombobox.combobox-filter(:dataProvider="comboboxDataProvider" :labelField="'email'" v-model="selectedItem" maxSelectedDisplay="3" multiSelect searchbox :placeholder="'Select an item'")
				KButton(@click="clientSideDataProvider.refresh(true)") Hard Refresh (Bust Cache)
				span Filtered: {{ filteredCount }} / Total: {{ totalCount }}
			KDatatable(
				:dataProvider="clientSideDataProvider"
				:visibleFields="visibleFields"
				:rowActions="rowActions"
				:bulkActions="bulkActions"
				urlPageParam="page2"
			)
	template(#code)
		CodeBlock
			pre.
				const provider = new CAPIFlatClientDataProvider({
				  pageSize: 10,
				  cacheStrategy: ECacheStrategy.ServerSession
				})
				provider.setAPIUrl('/api/exampleDataList')

				KDatatable(
				  :dataProvider="provider"
				  :visibleFields="['id', 'name', 'email']"
				  :rowActions="rowActions"
				  :bulkActions="bulkActions"
				)

ShowcaseViewer(title="Datatable with Progressive Batch Ingestion (batchSize: 50)")
	template(#showcase)
		p.description Demonstrates client-side sequential batch ingestion. When #[code batchSize: 50] is specified, Batch 1 is queried using standard server pagination (#[code ?pageNumber=1&pageSize=50]) and rendered immediately for instant interaction (zero perceived latency). Remaining batches stream sequentially in the background while #[code isBatchLoading] is active, progressively accumulating into #[code allData] without blocking the UI.
		KGrid(direction="column" gap="12px")
			.encryption-status-card
				.status-header
					KIcon(iconname="layers" :width="18" :height="18")
					strong Batch Ingestion Telemetry Console
				.status-badges
					span.badge(:class="batchIsLoading ? 'badge-loading' : 'badge-completed'") {{ batchIsLoading ? 'Streaming Batches in Background...' : 'All Batches Ingested' }}
					span.badge.badge-info {{ batchProgressLoaded }} / {{ batchProgressTotal }} Rows Loaded ({{ batchProgressPercent }}%)
					span.badge.badge-batches {{ batchEventsCount }} Batches Received
				.batch-progress-container
					.batch-progress-bar(:style="{ width: `${batchProgressPercent}%` }")

			KGrid(align="center")
				KButton(@click="handleBatchHardRefresh") Hard Refresh (Reload Batches)
				KButton(@click="batchDataProvider.refresh()") Soft Refresh
				span.count-badge Displaying Page: {{ batchCurrentPage }} / Page Size: 10

			ClientOnly
				KDatatable(
					:dataProvider="batchDataProvider"
					:visibleFields="['id', 'name', 'email', 'role', 'city']"
					:columnHeaders="{ id: 'ID', name: 'Full Name', email: 'Email Address', role: 'Role', city: 'City' }"
					v-model:currentPage="batchCurrentPage"
					urlPageParam="batchPage"
				)
	template(#code)
		CodeBlock
			pre.
				// 1. Initialize client-side provider with batchSize: 50
				const provider = new CAPIFlatClientDataProvider({
				  pageSize: 10,
				  batchSize: 50, // Fetches ?pageNumber=1&pageSize=50 initially, then streams remaining
				  cacheStrategy: ECacheStrategy.ServerSession,
				  cacheLifetime: 60 * 60 * 1000,
				  onBatchLoaded: (event) => {
				    console.log(`Batch ${event.pageNumber} loaded: ${event.totalLoaded}/${event.rowCount} rows`)
				  }
				})
				provider.setAPIUrl('/api/exampleDataList')

				// 2. React to telemetry state
				provider.subscribe((state) => {
				  console.log('Batch streaming active:', provider.isBatchLoading)
				  console.log('Progress:', provider.batchProgress?.percent + '%')
				})

				// 3. Render in KDatatable: Batch 1 renders immediately for zero initial latency
				KDatatable(
				  :dataProvider="provider"
				  :visibleFields="['id', 'name', 'email', 'role', 'city']"
				  :columnHeaders="{ id: 'ID', name: 'Full Name', email: 'Email Address', role: 'Role', city: 'City' }"
				  urlPageParam="batchPage"
				)

ShowcaseViewer(title="Datatable with server side data provider without bulkActions nor rowActions")
	template(#showcase)
		KGrid(direction="column")
			KGrid(align="center")
				KButton(@click="serverSideDataProvider.refresh(true)") Hard Refresh (Bust Cache)
				KButton(@click="serverSideDataProvider.refresh()") Soft Refresh
			ClientOnly
				KDatatable(
					:dataProvider="serverSideDataProvider"
					:visibleFields="visibleFields"
					urlPageParam="page"
				)
	template(#code)
		CodeBlock
			pre.
				const provider = new CAPIFlatServerDataProvider({
				  pageSize: 10,
				  cacheStrategy: ECacheStrategy.IndexedDB
				})
				provider.setAPIUrl('/api/exampleDataList')

				KDatatable(
				  :dataProvider="provider"
				  :visibleFields="['id', 'name', 'email']"
				)

ShowcaseViewer(title="Datatable with Custom Cell Slots")
	template(#showcase)
		p.description You can customize individual cells using named slots: #[code #cell-fieldName]
		KDatatable(
			:dataProvider="customSlotsDataProvider"
			:visibleFields="visibleFields"
			urlPageParam="page3"
		)
			template(#cell-id="{ value }")
				span.id-cell \#{{ value }}
			template(#cell-name="{ value }")
				.name-cell
					KIcon(iconname="user" :width="16" :height="16")
					strong {{ value }}
			template(#cell-email="{ value, row }")
				a.email-link(:href="`mailto:${value}`") {{ value }}
	template(#code)
		CodeBlock
			pre(v-pre).
				KDatatable(
				  :dataProvider="provider"
				  :visibleFields="['id', 'name', 'email']"
				)
				  template(#cell-id="{ value }")
				    span.id-cell \#{{ value }}

				  template(#cell-name="{ value }")
				    .name-cell
				      KIcon(iconname="user" :width="16" :height="16")
				      strong {{ value }}

				  template(#cell-email="{ value, row }")
				    a.email-link(:href="`mailto:${value}`") {{ value }}

ShowcaseViewer(title="Virtual Scrolling & Sticky Headers (10,000 Rows)")
	template(#showcase)
		p.description High-performance virtual scrolling with sticky table header rendering 10,000 items in ~20 visible DOM rows, supporting global dataset selection and bulk actions.
		KGrid(align="center")
			KTextbox(v-model="virtualSearch" placeholder="Filter by Name..." showClear)
			span Total Virtual Records: {{ virtualDatatableRows.length.toLocaleString() }}
		KDatatable(
			:dataProvider="virtualDatatableProvider"
			:visibleFields="['id', 'name', 'email', 'role', 'city']"
			:bulkActions="virtualBulkActions"
			:virtualScroll="true"
			:itemHeight="44"
			:viewportHeight="420"
			:buffer="5"
		)
	template(#code)
		CodeBlock
			pre(v-pre).
				const provider = new CFlatClientDataProvider()
				provider.setData(tenThousandRecords)

				const bulkActions: IKDatatableAction[] = [
				  {
				    label: 'Export Selected',
				    icon: 'download',
				    type: 'primary',
				    action: (selectedRows, selectAll, filter) => {
				      console.log('Export:', selectedRows, selectAll, filter)
				    }
				  },
				  {
				    label: 'Delete Selected',
				    icon: 'trash',
				    type: 'danger',
				    action: (selectedRows, selectAll, filter) => {
				      console.log('Delete:', selectedRows, selectAll, filter)
				    }
				  }
				]

				KDatatable(
				  :dataProvider="provider"
				  :visibleFields="['id', 'name', 'email', 'role', 'city']"
				  :bulkActions="bulkActions"
				  :virtualScroll="true"
				  :itemHeight="44"
				  :viewportHeight="420"
				  :buffer="5"
				)
</template>

<script lang="ts" setup>
import { ref, watch } from 'vue'
import {
	CAPIFlatClientDataProvider,
	CAPIFlatServerDataProvider,
	CFlatClientDataProvider,
	EDataFilterOperator,
	ECacheStrategy,
	type TDataRow,
	type IDataFilter,
	type IKDatatableAction
} from '@katlux/providers'
import { DATATABLE_DEFAULT_SORT, generateVirtualDatatableRows } from '~/data/datatableExamples'

const name = ref('')
const email = ref('')
const selectedItem = ref()
const visibleFields = ref(['id', 'name', 'email'])

const rowActions: IKDatatableAction[] = [
	{
		label: 'Edit',
		icon: 'edit',
		type: 'primary',
		iconOnly: true,
		action: (selectedRow: TDataRow) => { console.log('edit', selectedRow) }
	},
	{
		label: 'Delete',
		icon: 'trash',
		type: 'danger',
		iconOnly: true,
		visible: (row: TDataRow) => row.id % 2 === 0,
		action: (selectedRow: TDataRow) => { console.log('delete', selectedRow) }
	}
]

const bulkActions: IKDatatableAction[] = [
	{
		label: 'Delete Selected',
		icon: 'trash',
		type: 'danger',
		iconOnly: true,
		visible: (row: TDataRow) => row.id % 2 === 0,
		action: (selectedRows: TDataRow[], selectAll: boolean, filter?: IDataFilter | null) => {
			console.log('delete', selectedRows, selectAll, filter)
		}
	},
	{
		label: 'Edit Selected',
		icon: 'edit',
		type: 'primary',
		iconOnly: true,
		action: (selectedRows: TDataRow[], selectAll: boolean, filter?: IDataFilter | null) => {
			console.log('edit', selectedRows, selectAll, filter)
		}
	},
	{
		label: 'More Actions',
		icon: 'more-vertical',
		type: 'default',
		iconOnly: true,
		action: (selectedRows: TDataRow[], selectAll: boolean, filter?: IDataFilter | null) => {
			console.log('more', selectedRows, selectAll, filter)
		}
	}
]

const clientSideDataProvider = new CAPIFlatClientDataProvider({
	sortList: DATATABLE_DEFAULT_SORT,
	SSR: true,
	cacheStrategy: ECacheStrategy.ServerSession,
	cacheLifetime: 60 * 60 * 1000
})
clientSideDataProvider.setAPIUrl('/api/exampleDataList')

const batchCurrentPage = ref(1)
const batchIsLoading = ref(false)
const batchProgressLoaded = ref(0)
const batchProgressTotal = ref(0)
const batchProgressPercent = ref(0)
const batchEventsCount = ref(0)

const batchDataProvider = new CAPIFlatClientDataProvider({
	pageSize: 10,
	batchSize: 50,
	cacheStrategy: ECacheStrategy.ServerSession,
	cacheLifetime: 60 * 60 * 1000,
	onBatchLoaded: () => {
		batchEventsCount.value++
		updateBatchTelemetry()
	}
})
batchDataProvider.setAPIUrl('/api/exampleDataList')

const updateBatchTelemetry = () => {
	batchIsLoading.value = batchDataProvider.isBatchLoading
	if (batchDataProvider.batchProgress) {
		batchProgressLoaded.value = batchDataProvider.batchProgress.loaded
		batchProgressTotal.value = batchDataProvider.batchProgress.total
		batchProgressPercent.value = batchDataProvider.batchProgress.percent
	} else {
		batchProgressLoaded.value = batchDataProvider.allData.length
		batchProgressTotal.value = batchDataProvider.rowCount
		batchProgressPercent.value =
			batchDataProvider.rowCount > 0 && batchDataProvider.allData.length >= batchDataProvider.rowCount ? 100 : 0
	}
}

const handleBatchHardRefresh = async () => {
	batchEventsCount.value = 0
	await batchDataProvider.refresh(true)
}

batchDataProvider.subscribe(updateBatchTelemetry)
updateBatchTelemetry()

const customSlotsDataProvider = new CAPIFlatClientDataProvider({
	sortList: DATATABLE_DEFAULT_SORT,
	SSR: true,
	cacheStrategy: ECacheStrategy.ServerSession,
	cacheLifetime: 60 * 60 * 1000
})
customSlotsDataProvider.setAPIUrl('/api/exampleDataList')

const comboboxDataProvider = new CAPIFlatServerDataProvider({
	SSR: true,
	pageSize: 10,
	sortList: DATATABLE_DEFAULT_SORT,
	cacheStrategy: ECacheStrategy.IndexedDB,
	cacheLifetime: 60 * 60 * 1000,
	deduplicate: true
})
comboboxDataProvider.setAPIUrl('/api/exampleDataList')

const serverSideDataProvider = new CAPIFlatServerDataProvider({
	sortList: DATATABLE_DEFAULT_SORT,
	SSR: true,
	cacheStrategy: ECacheStrategy.IndexedDB,
	cacheLifetime: 60 * 60 * 1000,
	deduplicate: false,
	pageSize: 10
})
serverSideDataProvider.setAPIUrl('/api/exampleDataList')

const filteredCount = ref(0)
const totalCount = ref(0)
const updateCounts = () => {
	filteredCount.value = (clientSideDataProvider as any).filteredData?.length ?? (clientSideDataProvider as any).filteredData?.value?.length ?? clientSideDataProvider.rowCount ?? 0
	totalCount.value = (clientSideDataProvider as any).allData?.length ?? (clientSideDataProvider as any).allData?.value?.length ?? clientSideDataProvider.rowCount ?? 0
}
clientSideDataProvider.subscribe(updateCounts)
updateCounts()

watch(
	() => [name.value, email.value, selectedItem.value],
	([nameValue, emailValue, selectedValue]) => {
		const filters: IDataFilter[] = []
		const nameText = String(nameValue || '').trim().toLowerCase()
		const emailText = String(emailValue || '').trim().toLowerCase()

		if (nameText) filters.push({ operator: EDataFilterOperator.In, field: { name: nameText }, active: true })
		if (emailText) filters.push({ operator: EDataFilterOperator.In, field: { email: emailText }, active: true })

		if (selectedValue) {
			if (Array.isArray(selectedValue) && selectedValue.length > 0) {
				const orFilters: IDataFilter[] = selectedValue
					.filter((it) => it && it.email)
					.map((it) => ({ operator: EDataFilterOperator.Equal, field: { email: it.email }, active: true }))
				if (orFilters.length > 0) filters.push({ operator: EDataFilterOperator.Or, field: orFilters, active: true })
			} else if ((selectedValue as { email?: string } | null)?.email) {
				filters.push({
					operator: EDataFilterOperator.Equal,
					field: { email: (selectedValue as { email: string }).email },
					active: true
				})
			}
		}

		const filter: IDataFilter = { operator: EDataFilterOperator.And, field: filters, active: filters.length > 0 }
		clientSideDataProvider.setFilter(filter)
		serverSideDataProvider.setFilter(filter)
	}
)

const virtualSearch = ref('')
const virtualDatatableRows = generateVirtualDatatableRows()
const virtualDatatableProvider = new CFlatClientDataProvider()
virtualDatatableProvider.setData(virtualDatatableRows)

watch(virtualSearch, (query) => {
	virtualDatatableProvider.setFilter(query
		? { operator: EDataFilterOperator.In, field: { name: query }, active: true }
		: null)
})

const virtualBulkActions: IKDatatableAction[] = [
	{
		label: 'Export Selected',
		icon: 'download',
		type: 'primary',
		action: (selectedRows: TDataRow[], selectAll: boolean, filter?: IDataFilter | null) => {
			console.log('Export virtual items:', { selectedRows, selectAll, filter })
		}
	},
	{
		label: 'Delete Selected',
		icon: 'trash',
		type: 'danger',
		action: (selectedRows: TDataRow[], selectAll: boolean, filter?: IDataFilter | null) => {
			console.log('Delete virtual items:', { selectedRows, selectAll, filter })
		}
	}
]
</script>

<style lang="scss" scoped>
.combobox-filter {
	width: 500px;
	max-width: 100%;
}
.description {
	margin-bottom: 12px;
	color: var(--font-color-secondary);
	code {
		background: var(--neutral-200);
		color: var(--font-color-primary);
		padding: 2px 6px;
		border-radius: 4px;
		font-family: monospace;
	}
}
.id-cell {
	color: var(--font-color-secondary);
	font-family: monospace;
	background: var(--neutral-200);
	padding: 2px 8px;
	border-radius: 4px;
}
.name-cell {
	display: flex;
	align-items: center;
	gap: 8px;
}
.email-link {
	color: #007bff;
	text-decoration: none;
	&:hover { text-decoration: underline; }
}
.encryption-status-card {
	background: var(--panel-bg-default, var(--background-color-light, #ffffff));
	border: 1px solid var(--border-color-light, #e2e8f0);
	border-radius: var(--border-radius-lg, 12px);
	padding: 16px 20px;
	margin-bottom: 8px;
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
}
.status-header {
	display: flex;
	align-items: center;
	gap: 8px;
	color: var(--font-color-primary, #0f172a);
	font-size: 15px;
}
.status-badges {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
	margin: 12px 0 16px;
}
.badge {
	padding: 4px 10px;
	border-radius: 9999px;
	font-size: 12px;
	font-weight: 600;
	&.badge-info {
		background: rgba(59, 130, 246, 0.12);
		color: var(--info-color, #2563eb);
		border: 1px solid rgba(59, 130, 246, 0.25);
	}
	&.badge-loading {
		background: rgba(245, 158, 11, 0.12);
		color: var(--warning-color, #d97706);
		border: 1px solid rgba(245, 158, 11, 0.25);
	}
	&.badge-completed {
		background: rgba(16, 185, 129, 0.12);
		color: var(--success-color, #059669);
		border: 1px solid rgba(16, 185, 129, 0.25);
	}
	&.badge-batches {
		background: rgba(139, 92, 246, 0.12);
		color: #7c3aed;
		border: 1px solid rgba(139, 92, 246, 0.25);
	}
}
.batch-progress-container {
	width: 100%;
	height: 6px;
	background: var(--neutral-200, #e2e8f0);
	border-radius: 9999px;
	overflow: hidden;
	margin: 8px 0 4px;
}
.batch-progress-bar {
	height: 100%;
	background: linear-gradient(90deg, #3b82f6, #10b981);
	transition: width 0.3s ease;
}
.count-badge {
	font-size: 13px;
	color: var(--font-color-secondary, #64748b);
	font-weight: 500;
}
</style>

