<template lang="pug">
h1 Datatable
p.api-description Use the KDatatable component to display tabulated data from a DataProvider, with support for filtering, sorting, bulk actions, and row actions.

KTabs
	KTabItem(title="Examples" :isOpen="true")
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

		ShowcaseViewer(title="Client-Side Encrypted Dataset with Virtual Scrolling (100 Rows)")
			template(#showcase)
				p.description Demonstrates zero-trust in-memory security with virtual scrolling using #[code CFlatClientDataProvider] in unpaged mode. All 100 employee records are stored strictly encrypted in provider memory (#[code allData]), while the full dataset is decrypted for seamless virtual scrolling. The #[code KDatatable] component remains completely encryption-agnostic.
				KGrid(direction="column" gap="16px")
					DemoCryptoNotice
					.encryption-status-card
						.status-header
							KIcon(iconname="lock" :width="18" :height="18")
							strong Zero-Trust In-Memory Security Console
						.status-badges
							span.badge.badge-encrypted Total In-Memory Rows: 100 (Ciphertext in allData)
							span.badge.badge-decrypted Virtual Scroll View: {{ activePageRowsCount }} Rows Decrypted
							span.badge.badge-info Security Model: AES-GCM Zero-Trust Storage
						.inspector-grid
							.inspector-box
								.inspector-title
									span Storage Memory (Row \#{{ inactiveSampleIndex + 1 }} from #[code allData])
									span.status-tag.tag-encrypted AES-GCM Ciphertext
								pre.inspector-code {{ sampleEncryptedRow }}
							.inspector-box
								.inspector-title
									span Viewport Data (Row \#1 from #[code pageData])
									span.status-tag.tag-decrypted Decrypted Plaintext
								pre.inspector-code {{ sampleDecryptedRow }}
					ClientOnly
						KDatatable(
							:dataProvider="encryptedDataProvider"
							virtualScroll
							:itemHeight="44"
							:viewportHeight="400"
							:visibleFields="['id', 'name', 'role', 'department', 'salary', 'secretCode']"
							:columnHeaders="{ id: 'ID', name: 'Employee', role: 'Role', department: 'Department', salary: 'Salary (Decrypted on View)', secretCode: 'Access Key (Decrypted on View)' }"
						)
							template(#cell-salary="{ value }")
								span.salary-cell {{ value }}
							template(#cell-secretCode="{ value }")
								code.key-cell {{ value }}
			template(#code)
				CodeBlock
					pre(v-pre).
						// 1. Initialize client data provider with AES-GCM field encryption (pageSize: 10)
						const provider = new CFlatClientDataProvider({
						  pageSize: 10,
						  encryption: {
						    enabled: true,
						    key: () => useAuth().getSessionKey(), // Obtain dynamically per session (never store in runtimeConfig.public)
						    fields: ['salary', 'secretCode']
						  }
						})

						// 2. Ingest 100 rows: allData immediately converts to ciphertext in memory
						await provider.setData(oneHundredRecords)

						// 3. KDatatable is completely encryption-agnostic and scrolls with virtualScroll
						// Only the visible page slice (10 rows) is decrypted on demand by the provider
						KDatatable(
						  :dataProvider="provider"
						  virtualScroll
						  :itemHeight="44"
						  :viewportHeight="400"
						  :visibleFields="['id', 'name', 'role', 'department', 'salary', 'secretCode']"
						  :columnHeaders="{
						    salary: 'Salary (Decrypted on View)',
						    secretCode: 'Access Key (Decrypted on View)'
						  }"
						)

		ShowcaseViewer(title="Searchable API Server-Side Datatable with Encrypted Data (100 Rows)")
			template(#showcase)
				p.description Demonstrates a server-side datatable over a Cloudflare-compatible stateless Nitro API (#[code /api/encryptedDataList]). The server holds 100 enterprise records with sensitive fields (#[code name], #[code email], #[code salary]) encrypted at rest with AES-256-GCM. When filtering or searching, the stateless Cloudflare worker queries against HMAC-SHA256 blind indices and trigrams without decrypting records or persisting plaintext. The API returns encrypted page envelopes, which #[code CAPIFlatServerDataProvider] automatically decrypts on-the-fly for rendering in #[code KDatatable].
				KGrid(direction="column" gap="16px")
					DemoCryptoNotice(mode="server")
					.encryption-status-card
						.status-header
							KIcon(iconname="lock" :width="18" :height="18")
							strong Cloudflare Stateless Encrypted Pipeline Console
						.status-badges
							span.badge.badge-encrypted Server Storage: 100 Rows Encrypted (AES-GCM)
							span.badge.badge-info Architecture: Server-Side Blind Indexing Demo
							span.badge.badge-decrypted Client Viewport: 10 Page Rows Decrypted
							span.badge.badge-cloudflare Cloudflare Worker: Stateless & Lazy Hydrated
						.inspector-grid
							.inspector-box
								.inspector-title
									span Wire Payload (HTTP Response from #[code /api/encryptedDataList])
									span.status-tag.tag-encrypted AES-GCM Ciphertext
								pre.inspector-code {{ sampleServerWireRow }}
							.inspector-box
								.inspector-title
									span Client Viewport (Rendered #[code pageData[0]] in Datatable)
									span.status-tag.tag-decrypted Decrypted Plaintext
								pre.inspector-code {{ sampleServerDecryptedRow }}

					.disclosure-card
						.disclosure-header
							KIcon(iconname="info" :width="16" :height="16")
							strong Cryptographic Trust Model & Blind Index Disclosure
						.disclosure-content
							p
								strong Trust Model Architecture: 
								| This demonstration showcases server-side blind indexing where the server evaluates HMAC-SHA256 blind indices and trigrams over encrypted records. In a true end-to-end zero-plaintext deployment, the client calculates HMAC search tokens locally using a client-held HMAC key and transmits only token hashes to the server (#[code rewriteEncryptedFilters]), ensuring the server never observes plaintext search terms over the wire.
							p
								strong Security Disclosures on Blind Index Leakage:
							ul
								li
									strong Deterministic Equality Tokens (#[code ==], #[code in]): 
									| Leak frequency distribution histograms. Vulnerable to frequency analysis and dictionary attacks on low-entropy fields (e.g., gender, marital status, boolean flags, or city).
								li
									strong Bloom / Trigram Tokens (#[code in] Substring): 
									| Leak approximate term length and character combination patterns.
								li
									strong Safe Usage: 
									| Strictly recommended for high-entropy identifiers with dedicated, isolated HMAC keys (e.g., email address, SSN/tax ID, account number). Never index low-entropy enum fields.

					KGrid(align="center")
						KTextbox(v-model="encryptedServerSearch" placeholder="Search encrypted name, email or role/dept..." showClear style="width: 320px;")
						KButton(@click="serverSideEncryptedDataProvider.refresh(true)") Hard Refresh (Bust Cache)
						KButton(@click="serverSideEncryptedDataProvider.refresh()") Soft Refresh
						span.count-badge Filtered: {{ encryptedServerFilteredCount }} / Total: {{ encryptedServerTotalCount }}

					ClientOnly
						KDatatable(
							:dataProvider="serverSideEncryptedDataProvider"
							:visibleFields="['id', 'name', 'email', 'role', 'department', 'salary', 'status']"
							:columnHeaders="{ id: 'ID', name: 'Employee (Encrypted)', email: 'Email (Encrypted)', role: 'Role', department: 'Department', salary: 'Salary (Encrypted)', status: 'Status' }"
							urlPageParam="pageEnc"
						)
							template(#cell-salary="{ value }")
								span.salary-cell {{ value }}
							template(#cell-status="{ value }")
								span.status-pill(:class="`status-${String(value).toLowerCase().replace(/\\s+/g, '-')}`") {{ value }}
			template(#code)
				CodeBlock
					pre(v-pre).
						// 1. Configure Server-Side DataProvider with client decryption key & fields
						const provider = new CAPIFlatServerDataProvider({
						  pageSize: 10,
						  cacheStrategy: ECacheStrategy.IndexedDB,
						  cacheLifetime: 60 * 60 * 1000,
						  encryption: {
						    enabled: true,
						    key: () => useAuth().getSessionKey(), // Obtain dynamically per session (never store in runtimeConfig.public)
						    decryptOnSSR: false,
						    fields: ['name', 'email', 'salary']
						  }
						})
						provider.setAPIUrl('/api/encryptedDataList')

						// 2. Perform search: in this demo, search terms are evaluated via server-side blind indexing.
						// In strict E2EE zero-plaintext, client rewrites filters to blind index HMAC hashes locally first.
						watch(searchQuery, (q) => {
						  provider.setFilter(q ? {
						    operator: EDataFilterOperator.In,
						    field: { name: q },
						    active: true
						  } : null)
						})

						// 3. API returns encrypted envelopes over the wire; CAPIFlatServerDataProvider decrypts page rows on arrival
						KDatatable(
						  :dataProvider="provider"
						  :visibleFields="['id', 'name', 'email', 'role', 'department', 'salary', 'status']"
						)


	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Attributes
				p.api-description Configure the KDatatable component using these attributes.
				table.api-table
					thead
						tr
							th Name
							th Type
							th Default
							th Description
					tbody
						tr
							td dataProvider
							td 
								NuxtLink(to="/providers/classes/ADataProvider") ADataProvider
							td -
							td Required. The data provider instance to fetch tabulated data
						tr
							td visibleFields
							td Array&lt;string&gt; | null
							td null
							td Array of field keys to display as columns (e.g. ['id', 'name'])
						tr
							td columnHeaders
							td Record&lt;string, string&gt;
							td {}
							td Maps field keys to human-readable labels for the header row
						tr
							td columnWidths
							td Record&lt;string, string&gt;
							td {}
							td Maps field keys to CSS widths (e.g. { name: '200px' })
						tr
							td rowActions
							td 
								NuxtLink(to="/components/interfaces/IKDatatableAction") Array&lt;IKDatatableAction&gt;
							td []
							td Array of action definitions { label, action(row) } for each row
						tr
							td bulkActions
							td 
								NuxtLink(to="/components/interfaces/IKDatatableAction") Array&lt;IKDatatableAction&gt;
							td []
							td Array of bulk action definitions { label, action(selectedRows, selectAll, filter) }. When provided, multi-selection checkboxes on rows and the header select-all checkbox are automatically enabled.
						tr
							td emptyStateText
							td string
							td 'no result'
							td Text to display when dataset is empty
						tr
							td emptyFilterStateText
							td string
							td 'no result found for filter'
							td Text to display when filtered dataset is empty
						tr
							td currentPage (v-model:currentPage)
							td number
							td undefined
							td Current page number with two-way sync to provider
						tr
							td pageSize (v-model:pageSize)
							td number
							td undefined
							td Page size number with two-way sync to provider
						tr
							td sortList (v-model:sortList)
							td IDataSort[]
							td undefined
							td Active sorting definitions with two-way sync
						tr
							td filter (v-model:filter)
							td IDataFilter | null
							td undefined
							td Active filter object with two-way sync
						tr
							td selectedRows (v-model:selectedRows)
							td any[]
							td undefined
							td Array of currently selected row objects with two-way sync
						tr
							td selectAll (v-model:selectAll)
							td boolean
							td undefined
							td Header select-all boolean state with two-way sync
						tr
							td virtualScroll
							td boolean
							td false
							td Enable virtual windowing to render large datasets with sticky headers
						tr
							td itemHeight
							td number
							td 40
							td Height of each row in pixels for virtualization calculations
						tr
							td viewportHeight
							td number
							td 500
							td Height of the virtual scrollable container in pixels
						tr
							td buffer
							td number
							td 5
							td Number of extra off-screen rows rendered above and below viewport
			KPanel
				template(#header) Slots
				p.api-description Customize the look and feel of headers and cells.
				table.api-table
					thead
						tr
							th Name
							th Description
					tbody
						tr
							td cell-[fieldName]
							td Custom render slot for a specific column field (Props: row, field, value)
						tr
							td header-[fieldName]
							td Custom render slot for a specific column header (Props: field)
			KPanel
				template(#header) Events
				p.api-description Listen to component state changes.
				table.api-table
					thead
						tr
							th Name
							th Description
					tbody
						tr
							td @update:currentPage
							td Triggered when active page changes (number)
						tr
							td @update:pageSize
							td Triggered when page size changes (number)
						tr
							td @update:sortList
							td Triggered when sort definitions change (IDataSort[])
						tr
							td @update:filter
							td Triggered when filter definition changes (IDataFilter | null)
						tr
							td @update:selectedRows
							td Triggered when the selection of rows changes (Array&lt;any&gt;)
						tr
							td @update:selectAll
							td Triggered when the "Select All" state changes (boolean)
						tr
							td @update:unselectedRows
							td Triggered when unselected rows change in dataset select-all mode (Array&lt;any&gt;)
						tr
							td @update:selectAllScope
							td Triggered when select all scope changes ('page' | 'dataset')
</template>

<script lang="ts" setup>
	import { ref, computed, watch, onMounted } from 'vue'
	import { CAPIFlatClientDataProvider, CAPIFlatServerDataProvider, CFlatClientDataProvider } from '@katlux/providers'
	import type {
		TDataRow,
		IDataFilter,
		IDataSort,
		IKDatatableAction,
	} from '@katlux/providers'
	import {EDataFilterOperator} from '@katlux/providers'
	import { ECacheStrategy } from '@katlux/providers'
	import { useDemoCrypto } from '~/composables/useDemoCrypto'

	const { getClientKey, getServerDemoKey } = useDemoCrypto()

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
			action: (selectedRow: TDataRow) => {
				console.log('edit', selectedRow)
			},
		},
		{
			label: 'Delete',
			icon: 'trash',
			type: 'danger',
			iconOnly: true,
			visible: (row: TDataRow) => row.id % 2 === 0, // Example: Only show for even IDs
			action: (selectedRow: TDataRow) => {
				console.log('delete', selectedRow)
			},
		},
	]

	const bulkActions: IKDatatableAction[] = [
		{
			label: 'Delete Selected',
			icon: 'trash',
			type: 'danger',
			iconOnly: true,
			visible: (row: TDataRow) => row.id % 2 === 0, // Example: Only show/apply for even IDs
			action: (selectedRows: TDataRow[], selectAll: boolean, filter?: IDataFilter | null) => {
				console.log('delete', selectedRows, selectAll, filter)
			},
		},
		{
			label: 'Edit Selected',
			icon: 'edit',
			type: 'primary',
			iconOnly: true,
			action: (selectedRows: TDataRow[], selectAll: boolean, filter?: IDataFilter | null) => {
				console.log('edit', selectedRows, selectAll, filter)
			},
		},
		{
			label: 'More Actions',
			icon: 'more-vertical',
			type: 'default',
			iconOnly: true,
			action: (selectedRows: TDataRow[], selectAll: boolean, filter?: IDataFilter | null) => {
				console.log('more', selectedRows, selectAll, filter)
			},
		},
	]
	const sortList: IDataSort[] = [
		{
			field: 'name',
			direction: 'asc',
		},
		{
			field: 'id',
			direction: 'asc',
		},
	]

	const clientSideDataProvider = new CAPIFlatClientDataProvider({
		sortList: sortList,
		SSR: true,
		cacheStrategy: ECacheStrategy.ServerSession,
		cacheLifetime: 60 * 60 * 1000,
	})
	clientSideDataProvider.setAPIUrl('/api/exampleDataList')

	// Progressive Batch Ingestion Provider Setup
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
		sortList: sortList,
		SSR: true,
		cacheStrategy: ECacheStrategy.ServerSession,
		cacheLifetime: 60 * 60 * 1000,
	})
	customSlotsDataProvider.setAPIUrl('/api/exampleDataList')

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

			const nameText = String(nameValue || '')
				.trim()
				.toLowerCase()
			const emailText = String(emailValue || '')
				.trim()
				.toLowerCase()

			if (nameText) {
				filters.push({
					operator: EDataFilterOperator.In,
					field: { name: nameText },
					active: true,
				})
			}

			if (emailText) {
				filters.push({
					operator: EDataFilterOperator.In,
					field: { email: emailText },
					active: true,
				})
			}

			if (selectedValue) {
				if (Array.isArray(selectedValue) && selectedValue.length > 0) {
					const orFilters: IDataFilter[] = selectedValue
						.filter((it) => it && it.email)
						.map((it) => ({
							operator: EDataFilterOperator.Equal,
							field: { email: it.email },
							active: true,
						}))
					if (orFilters.length > 0) {
						filters.push({
							operator: EDataFilterOperator.Or,
							field: orFilters,
							active: true,
						})
					}
				} else if (
					(selectedValue as { email?: string } | null)?.email
				) {
					filters.push({
						operator: EDataFilterOperator.Equal,
						field: {
							email: (selectedValue as { email: string }).email,
						},
						active: true,
					})
				}
			}

			const filter: IDataFilter = {
				operator: EDataFilterOperator.And,
				field: filters,
				active: filters.length > 0,
			}
			clientSideDataProvider.setFilter(filter)
			serverSideDataProvider.setFilter(filter)
		}
	)
	const comboboxDataProvider = new CAPIFlatServerDataProvider({
		SSR: true,
		pageSize: 10,
		sortList: sortList,
		cacheStrategy: ECacheStrategy.IndexedDB,
		cacheLifetime: 60 * 60 * 1000,
		deduplicate: true
	})
	comboboxDataProvider.setAPIUrl('/api/exampleDataList')

	const serverSideDataProvider = new CAPIFlatServerDataProvider({
		sortList: sortList,
		SSR: true,
		cacheStrategy: ECacheStrategy.IndexedDB,
		cacheLifetime: 60 * 60 * 1000,
		deduplicate: false,
		pageSize: 10,
	})
	serverSideDataProvider.setAPIUrl('/api/exampleDataList')

	// Virtual Scrolling Setup (10,000 items)
	const virtualSearch = ref('')
	const virtualDatatableRows = Array.from({ length: 10000 }, (_, i) => ({
		id: i + 1,
		name: `User ${i + 1}`,
		email: `user${i + 1}@enterprise.org`,
		role: i % 3 === 0 ? 'Admin' : i % 3 === 1 ? 'Editor' : 'Viewer',
		city: ['New York', 'London', 'Tokyo', 'Berlin', 'Paris'][i % 5]
	}))
	const virtualDatatableProvider = new CFlatClientDataProvider()
	virtualDatatableProvider.setData(virtualDatatableRows)

	watch(virtualSearch, (query) => {
		if (query) {
			virtualDatatableProvider.setFilter({
				operator: EDataFilterOperator.In,
				field: { name: query },
				active: true
			})
		} else {
			virtualDatatableProvider.setFilter(null)
		}
	})

	const virtualBulkActions: IKDatatableAction[] = [
		{
			label: 'Export Selected',
			icon: 'download',
			type: 'primary',
			action: (selectedRows: TDataRow[], selectAll: boolean, filter?: IDataFilter | null) => {
				console.log('Export virtual items:', { selectedRows, selectAll, filter })
			},
		},
		{
			label: 'Delete Selected',
			icon: 'trash',
			type: 'danger',
			action: (selectedRows: TDataRow[], selectAll: boolean, filter?: IDataFilter | null) => {
				console.log('Delete virtual items:', { selectedRows, selectAll, filter })
			},
		},
	]

	// Encrypted Dataset Setup (100 rows with client-side field encryption)
	const encryptedRowsData = Array.from({ length: 100 }, (_, i) => ({
		id: i + 1,
		name: ['Elena Rostova', 'Marcus Vance', 'Sarah Jenkins', 'David Chen', 'Amina Diallo', 'Lucas Meyer', 'Chloe Martin', 'Kenji Sato', 'Ingrid Lindholm', 'Carlos Santana'][i % 10] + ` (#${i + 1})`,
		role: ['Security Analyst', 'Cryptographer', 'Lead Architect', 'DevOps Engineer', 'Compliance Officer'][i % 5],
		department: ['Infosec', 'Core Engineering', 'Infrastructure', 'Risk & Audit', 'Identity & Access'][i % 5],
		salary: `$${(85000 + (i * 1250)).toLocaleString()}`,
		secretCode: `SEC-KTX-${String(i + 1).padStart(4, '0')}-${(1000 + i * 37) % 9999}`,
	}))

	const encryptedDataProvider = new CFlatClientDataProvider({
		idKey: 'id',
		pageSize: 10,
		encryption: {
			enabled: true,
			key: () => getClientKey(),
			fields: ['salary', 'secretCode'],
		},
	})

	const activePageRowsCount = ref(0)
	const inactiveSampleIndex = ref(45)
	const sampleEncryptedRow = ref('Encrypting in-memory rows...')
	const sampleDecryptedRow = ref('Decrypting visible page slice...')

	const syncEncryptionInspector = () => {
		activePageRowsCount.value = encryptedDataProvider.pageData?.length || 0

		// Sample an in-memory row from allData to prove it remains ciphertext at rest in memory
		const sampleIdx = 45
		inactiveSampleIndex.value = sampleIdx

		const inactive = encryptedDataProvider.allData?.[sampleIdx]
		if (inactive) {
			sampleEncryptedRow.value = JSON.stringify({
				id: (inactive as any).id,
				name: (inactive as any).name,
				salary: (inactive as any).salary,
				secretCode: (inactive as any).secretCode
			}, null, 2)
		}

		const active = encryptedDataProvider.pageData?.[0]
		if (active) {
			sampleDecryptedRow.value = JSON.stringify({
				id: (active as any).id,
				name: (active as any).name,
				salary: (active as any).salary,
				secretCode: (active as any).secretCode
			}, null, 2)
		}
	}

	encryptedDataProvider.subscribe(() => {
		syncEncryptionInspector()
	})

	onMounted(async () => {
		await encryptedDataProvider.setData(encryptedRowsData)
		syncEncryptionInspector()
	})

	// Searchable API Server-Side Datatable with Encrypted Data (100 Rows)
	const encryptedServerSearch = ref('')
	const encryptedServerFilteredCount = ref(100)
	const encryptedServerTotalCount = ref(100)
	const sampleServerWireRow = ref('Fetching wire payload from /api/encryptedDataList...')
	const sampleServerDecryptedRow = ref('Decrypting visible page slice...')

	const serverSideEncryptedDataProvider = new CAPIFlatServerDataProvider({
		idKey: 'id',
		pageSize: 10,
		SSR: true,
		cacheStrategy: ECacheStrategy.IndexedDB,
		cacheLifetime: 60 * 60 * 1000,
		deduplicate: false,
		encryption: {
			enabled: true,
			key: () => getServerDemoKey(),
			decryptOnSSR: false,
			fields: ['name', 'email', 'salary']
		}
	})
	serverSideEncryptedDataProvider.setAPIUrl('/api/encryptedDataList')

	serverSideEncryptedDataProvider.requestProvider.onDataReceived((data: any) => {
		if (data) {
			if (data.rowCount !== undefined) {
				encryptedServerFilteredCount.value = data.rowCount
			}
			const firstWire = data.rows?.[0]
			if (firstWire) {
				sampleServerWireRow.value = JSON.stringify({
					id: firstWire.id,
					name: firstWire.name,
					email: firstWire.email,
					role: firstWire.role,
					salary: firstWire.salary
				}, null, 2)
			}
		}
	})

	serverSideEncryptedDataProvider.subscribe(() => {
		const firstDec = serverSideEncryptedDataProvider.pageData?.[0]
		if (firstDec) {
			sampleServerDecryptedRow.value = JSON.stringify({
				id: (firstDec as any).id,
				name: (firstDec as any).name,
				email: (firstDec as any).email,
				role: (firstDec as any).role,
				salary: (firstDec as any).salary
			}, null, 2)
		}
		if (serverSideEncryptedDataProvider.rowCount !== undefined) {
			encryptedServerFilteredCount.value = serverSideEncryptedDataProvider.rowCount
		}
	})

	watch(encryptedServerSearch, (query) => {
		const q = query?.trim()
		if (q) {
			serverSideEncryptedDataProvider.setFilter({
				operator: EDataFilterOperator.In,
				field: { name: q },
				active: true
			})
		} else {
			serverSideEncryptedDataProvider.setFilter(null)
		}
	})

	void visibleFields.value
	void filteredCount.value
	void totalCount.value
	void selectedItem.value
	void comboboxDataProvider
	void activePageRowsCount.value
	void inactiveSampleIndex.value
	void sampleEncryptedRow.value
	void sampleDecryptedRow.value
	void encryptedServerSearch.value
	void encryptedServerFilteredCount.value
	void encryptedServerTotalCount.value
	void sampleServerWireRow.value
	void sampleServerDecryptedRow.value
	void serverSideEncryptedDataProvider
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
		&:hover {
			text-decoration: underline;
		}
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
		&.badge-encrypted {
			background: rgba(239, 68, 68, 0.12);
			color: var(--error-color, #dc2626);
			border: 1px solid rgba(239, 68, 68, 0.25);
		}
		&.badge-decrypted {
			background: rgba(16, 185, 129, 0.12);
			color: var(--success-color, #059669);
			border: 1px solid rgba(16, 185, 129, 0.25);
		}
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
	.inspector-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
		gap: 16px;
	}
	.inspector-box {
		background: #0f172a;
		border: 1px solid #1e293b;
		border-radius: 8px;
		padding: 12px 14px;
	}
	.inspector-title {
		display: flex;
		justify-content: space-between;
		align-items: center;
		font-size: 11px;
		font-weight: 600;
		color: #94a3b8;
		margin-bottom: 8px;
		code {
			background: #1e293b;
			color: #38bdf8;
			padding: 1px 4px;
			border-radius: 4px;
		}
	}
	.status-tag {
		font-size: 10px;
		font-weight: 700;
		padding: 2px 6px;
		border-radius: 4px;
		text-transform: uppercase;
		letter-spacing: 0.5px;
		&.tag-encrypted {
			background: #7f1d1d;
			color: #fca5a5;
		}
		&.tag-decrypted {
			background: #064e3b;
			color: #6ee7b7;
		}
	}
	.inspector-code {
		margin: 0;
		font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
		font-size: 11px;
		line-height: 1.45;
		background: #090d16 !important;
		color: #f1f5f9 !important;
		border: 1px solid #1e293b;
		border-radius: 6px;
		padding: 10px 12px;
		max-height: 160px;
		overflow-y: auto;
		white-space: pre-wrap;
		word-break: break-all;
	}
	.salary-cell {
		color: var(--success-color, #10b981);
		font-weight: 600;
	}
	.key-cell {
		background: var(--neutral-200, #f1f5f9);
		color: var(--font-color-primary, #0f172a);
		padding: 2px 6px;
		border-radius: 4px;
		font-family: monospace;
		font-size: 12px;
	}

	.badge-cloudflare {
		background: rgba(249, 115, 22, 0.12);
		color: #ea580c;
		border: 1px solid rgba(249, 115, 22, 0.25);
	}
	.count-badge {
		font-size: 13px;
		color: var(--font-color-secondary, #64748b);
		font-weight: 500;
	}
	.status-pill {
		display: inline-block;
		padding: 2px 8px;
		border-radius: 9999px;
		font-size: 11px;
		font-weight: 600;
		&.status-active {
			background: rgba(16, 185, 129, 0.12);
			color: var(--success-color, #10b981);
		}
		&.status-remote {
			background: rgba(59, 130, 246, 0.12);
			color: var(--info-color, #3b82f6);
		}
		&.status-on-leave {
			background: rgba(234, 179, 8, 0.12);
			color: var(--warning-color, #f59e0b);
		}
	}

	.disclosure-card {
		background: var(--background-color-light, var(--panel-bg-default, rgba(15, 23, 42, 0.6)));
		border: 1px solid var(--border-color-medium, #334155);
		border-left: 4px solid var(--info-color, #3b82f6);
		border-radius: 8px;
		padding: 14px 16px;
		font-size: 0.85rem;
		line-height: 1.55;
		color: var(--font-color-primary, #334155);

		.disclosure-header {
			display: flex;
			align-items: center;
			gap: 8px;
			font-weight: 600;
			color: var(--info-color, #3b82f6);
			margin-bottom: 8px;
		}

		.disclosure-content {
			p {
				margin: 0 0 6px 0;
			}
			code {
				background: var(--neutral-200, rgba(30, 41, 59, 0.8));
				color: var(--font-color-primary);
				padding: 1px 5px;
				border-radius: 4px;
				font-family: monospace;
			}
			ul {
				margin: 4px 0 0 18px;
				padding: 0;
				li {
					margin-bottom: 4px;
				}
			}
		}
	}
</style>
