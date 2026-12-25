<template lang="pug">
h1 DataIterator
p.api-description Use the KDataIterator component to display data collections flexibly by providing custom row templates while retaining pagination, filtering, and selection capabilities.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Basic Data Iterator")
			template(#showcase)
				KGrid(direction="column" gap="10px" align="stretch")
					KTextbox(v-model="search" placeholder="Search..." showClear)
					KDataIterator(:dataProvider="dataProvider" :rowActions="rowActions" :bulkActions="bulkActions" :columns="3" showLayoutToggle)
						template(#row="{ row }")
							KPanel.iterator-card
								template(#header) {{ row.name }}
								KGrid(justify="space-between" align="center")
									KGrid(gap="15px")
										span.data-id ID: {{ row.id }}
										span.data-email ✉️ {{ row.email }}
									KGrid(gap="10px")
										KTooltip(text="Edit")
											KButton(size="small" iconOnly type="primary" @click="editRecord(row)")
												template(#icon)
													KIcon(iconname="edit" :width="14" :height="14")
										KTooltip(text="Delete")
											KButton(size="small" iconOnly type="danger" @click="deleteRecord(row)")
												template(#icon)
													KIcon(iconname="trash" :width="14" :height="14")
			template(#code)
				CodeBlock
					pre(v-pre).
						// 1. Setup Data Provider
						const dataProvider = new CAPIFlatServerDataProvider({ pageSize: 12 })
						dataProvider.setAPIUrl('/api/exampleDataList')

						// 2. Use Component with Layout Toggle & Icon Buttons
						KDataIterator(:dataProvider="dataProvider" :bulkActions="bulkActions" :columns="3" showLayoutToggle)
						  template(#row="{ row }")
						    .my-card
						      span {{ row.name }}
						      KTooltip(text="Edit")
						        KButton(iconOnly type="primary" @click="editRecord(row)")
						          template(#icon)
						            KIcon(iconname="edit" :width="14" :height="14")

		ShowcaseViewer(title="Virtual Scrolling Data Iterator (5,000 Cards)")
			template(#showcase)
				p.description Demonstrates virtual windowing for custom card templates with 5,000 items, mounting only ~12 cards in the DOM at any time.
				KDataIterator(
					:dataProvider="virtualIteratorProvider"
					:virtualScroll="true"
					:itemHeight="80"
					:viewportHeight="400"
					:buffer="3"
				)
					template(#row="{ row }")
						KPanel.iterator-card
							template(#header) {{ row.name }}
							KGrid(justify="space-between" align="center")
								KGrid(gap="15px")
									span.data-id ID: {{ row.id }}
									span.data-email ✉️ {{ row.email }}
								span.data-role Role: {{ row.role }}
			template(#code)
				CodeBlock
					pre(v-pre).
						const virtualProvider = new CFlatClientDataProvider()
						virtualProvider.setData(fiveThousandItems)

						KDataIterator(
						  :dataProvider="virtualProvider"
						  :virtualScroll="true"
						  :itemHeight="80"
						  :viewportHeight="400"
						  :buffer="3"
						)
						  template(#row="{ row }")
						    .my-card
						      strong {{ row.name }}
		ShowcaseViewer(title="Zero-Trust Encrypted Cards (On-Demand Page Decryption)")
			template(#showcase)
				p.api-description Demonstrates rendering custom cards from a client data provider where sensitive patient medical records (SSN, medical condition, confidential treatment billing) are encrypted at rest with AES-GCM. The #[code KDataIterator] seamlessly iterates over decrypted page records while records in memory remain ciphertext.
				KGrid(direction="column" gap="16px")
					DemoCryptoNotice
					.encryption-status-card
						.status-header
							KIcon(iconname="lock" :width="18" :height="18")
							strong Zero-Trust In-Memory Security Console
						.status-badges
							span.badge.badge-encrypted Total Encrypted Cards: {{ encryptedPatientCards.length }} (In-Memory)
							span.badge.badge-decrypted Active Page Cards: {{ encryptedIteratorProvider.pageData?.length || 0 }} (Decrypted)
							span.badge.badge-info Algorithm: AES-GCM (Hardware Accelerated)
						.inspector-grid
							.inspector-box
								.inspector-title
									span Inactive Record Memory (from #[code allData])
									span.status-tag.tag-encrypted AES-GCM Ciphertext
								pre.inspector-code(tabindex="0") {{ sampleEncryptedIteratorRow }}
							.inspector-box
								.inspector-title
									span Active Decrypted Card (from #[code pageData])
									span.status-tag.tag-decrypted Decrypted Plaintext
								pre.inspector-code(tabindex="0") {{ sampleDecryptedIteratorRow }}
					KDataIterator(:dataProvider="encryptedIteratorProvider")
						template(#row="{ row }")
							KPanel.iterator-card
								template(#header)
									span 🩺 {{ row.name }}
								KGrid(justify="space-between" align="center")
									KGrid(gap="15px")
										span.data-id ID: {{ row.id }}
										span.data-tag Condition: {{ row.diagnosis }}
										span.data-secret SSN: {{ row.ssn }}
									span.billing-amount Cost: {{ row.billing }}
			template(#code)
				CodeBlock
					pre(v-pre).
						// 1. Setup Data Provider with AES-GCM Field Encryption
						const provider = new CFlatClientDataProvider({
						  pageSize: 4,
						  encryption: {
						    enabled: true,
						    key: () => useAuth().getSessionKey(), // Obtain dynamically per session (never store in runtimeConfig.public)
						    fields: ['diagnosis', 'ssn', 'billing']
						  }
						})
						await provider.setData(patientRecords)

						// 2. KDataIterator remains completely encryption-agnostic
						KDataIterator(:dataProvider="provider")
						  template(#row="{ row }")
						    .patient-card
						      strong {{ row.name }}
						      span Condition: {{ row.diagnosis }}
						      span SSN: {{ row.ssn }}
						      span Cost: {{ row.billing }}

	KTabItem(title="API Reference")
		KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KDataIterator component using these attributes.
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
									td Required. Provides data and handles pagination/filtering logic
								tr
									td rowActions
									td 
										NuxtLink(to="/components/interfaces/IKDatatableAction") Array&lt;IKDatatableAction&gt;
									td []
									td Array of per-item action definitions passed to row slot
								tr
									td bulkActions
									td 
										NuxtLink(to="/components/interfaces/IKDatatableAction") Array&lt;IKDatatableAction&gt;
									td []
									td Array of bulk action objects
								tr
									td search (v-model:search)
									td string
									td ''
									td Search string with two-way binding
								tr
									td currentPage (v-model:currentPage) / page
									td number
									td 1
									td Current active page with two-way sync to provider in paged mode, or derived virtual window page with scrollToIndex seeking when virtualScroll is true
								tr
									td pageSize (v-model:pageSize) / itemsPerPage
									td number
									td 10
									td Number of items to display per page with two-way binding (itemsPerPage is supported as an alias, including on initial mount)
								tr
									td selectedRows (v-model:selectedRows)
									td any[]
									td []
									td Array of currently selected row items with two-way binding
								tr
									td selectAll (v-model:selectAll)
									td boolean
									td false
									td Header select-all boolean state with two-way binding
								tr
									td unselectedRows (v-model:unselectedRows)
									td any[]
									td []
									td Excluded row objects when selectAll is true in dataset scope
								tr
									td selectAllScope
									td 'page' | 'dataset'
									td 'page'
									td Scope for select-all toggle. Automatically defaults/overrides to 'dataset' when virtualScroll is true
								tr
									td loading
									td boolean
									td false
									td Controls the loading layout visibility
								tr
									td visibleFields
									td string[]
									td null
									td Array of field keys to expose to item rendering (null = all fields).
								tr
									td v-model:filter / filter
									td 
										NuxtLink(to="/providers/interfaces/IDataFilter") IDataFilter | null
									td undefined
									td Active data provider filter with two-way sync
								tr
									td virtualScroll
									td boolean
									td false
									td Enable virtual windowing to render large collections efficiently
								tr
									td itemHeight
									td number | ((row: TDataRow, index: number) =&gt; number)
									td 60
									td Fixed or per-item dynamic height in pixels for virtual calculations
								tr
									td gap
									td number
									td 10
									td Gap between items in pixels (combined with itemHeight into virtual pitch height)
								tr
									td viewportHeight
									td number
									td 500
									td Height of the virtual scroll container in pixels
								tr
									td buffer
									td number
									td 5
									td Extra items rendered before and after the visible viewport
								tr
									td urlPageParam
									td string
									td undefined
									td Optional URL query parameter name for syncing controlled pagination with the browser URL
								tr
									td layout (v-model:layout)
									td 'list' | 'grid'
									td 'list'
									td Item layout mode ('list' stacked or 'grid' multi-column) with two-way sync
								tr
									td columns (v-model:columns)
									td number | string
									td 3
									td Number of columns when layout is 'grid'
								tr
									td showLayoutToggle
									td boolean
									td false
									td Displays built-in List / Grid layout switcher controls in the iterator toolbar
					KPanel
						template(#header) Events
						p.api-description Events emitted by the KDataIterator component.
						table.api-table
							thead
								tr
									th Name
									th Payload
									th Description
							tbody
								tr
									td update:currentPage
									td number
									td Emitted when current page changes
								tr
									td update:pageSize
									td number
									td Emitted when page size changes
								tr
									td update:search
									td string
									td Emitted when search string changes
								tr
									td update:selectedRows
									td any[]
									td Emitted when selected rows change
								tr
									td update:selectAll
									td boolean
									td Emitted when selectAll toggles
								tr
									td update:selectAllScope
									td 'page' | 'dataset'
									td Emitted when selectAllScope changes
								tr
									td update:unselectedRows
									td any[]
									td Emitted when unselected rows change in dataset select-all mode
								tr
									td update:filter
									td IDataFilter | null
									td Emitted when filter changes
								tr
									td update:layout
									td 'list' | 'grid'
									td Emitted when layout mode switches between 'list' and 'grid'
								tr
									td update:columns
									td number
									td Emitted when grid column count changes
					KPanel
						template(#header) Slots
						table.api-table
							thead
								tr
									th Name
									th Props
									th Description
							tbody
								tr
									td default
									td { row, index }
									td Default slot to render individual item cards
								tr
									td row
									td { row, index }
									td Fallback standard row template (alias for default)
								tr
									td error
									td { error, row, retry }
									td Custom error fallback rendered for failed virtual window items or failed dataset loads
</template>

<script lang="ts" setup>
import { ref, watch, onMounted } from 'vue'
import { CAPIFlatServerDataProvider, CFlatClientDataProvider } from '@katlux/providers'
import { EDataFilterOperator, type TDataRow, type IKDatatableAction } from '@katlux/providers'
import { useDemoCrypto } from '~/composables/useDemoCrypto'

const { getClientKey } = useDemoCrypto()

const dataProvider = new CAPIFlatServerDataProvider({
	pageSize: 12,
})
dataProvider.setAPIUrl('/api/exampleDataList')

const search = ref('')

// Virtual Data Provider (5,000 items)
const virtualIteratorItems = Array.from({ length: 5000 }, (_, i) => ({
	id: i + 1,
	name: `Member ${i + 1}`,
	email: `member${i + 1}@organization.io`,
	role: i % 2 === 0 ? 'Contributor' : 'Maintainer'
}))
const virtualIteratorProvider = new CFlatClientDataProvider()
virtualIteratorProvider.setData(virtualIteratorItems)

// Encrypted Cards Data Provider (Medical / Patient Records)
const encryptedPatientCards = Array.from({ length: 30 }, (_, i) => ({
	id: i + 1,
	name: ['Alexander Reed', 'Beatrice Thorne', 'Charles Montgomery', 'Diana Prince', 'Edward Norton', 'Fiona Gallagher'][i % 6] + ` (#${i + 1})`,
	diagnosis: ['Hypertension Tier 2', 'Acute Bronchitis', 'Type 1 Diabetes', 'Coronary Angioplasty', 'Lumbar Radiculopathy'][i % 5],
	ssn: `***-**-${(1000 + i * 43) % 9999}`,
	billing: `$${(2400 + i * 180).toLocaleString()}.00`
}))

const encryptedIteratorProvider = new CFlatClientDataProvider({
	idKey: 'id',
	pageSize: 4,
	encryption: {
		enabled: true,
		key: () => getClientKey(),
		fields: ['diagnosis', 'ssn', 'billing']
	}
})

const sampleEncryptedIteratorRow = ref('Encrypting in-memory records...')
const sampleDecryptedIteratorRow = ref('Decrypting active card slice...')

const syncIteratorEncryptionInspector = () => {
	const inactive = encryptedIteratorProvider.allData?.[12]
	if (inactive) {
		sampleEncryptedIteratorRow.value = JSON.stringify({
			id: inactive.id,
			name: inactive.name,
			diagnosis: inactive.diagnosis,
			ssn: inactive.ssn,
			billing: inactive.billing
		}, null, 2)
	}
	const active = encryptedIteratorProvider.pageData?.[0]
	if (active) {
		sampleDecryptedIteratorRow.value = JSON.stringify({
			id: active.id,
			name: active.name,
			diagnosis: active.diagnosis,
			ssn: active.ssn,
			billing: active.billing
		}, null, 2)
	}
}

encryptedIteratorProvider.subscribe(() => {
	syncIteratorEncryptionInspector()
})

onMounted(async () => {
	await encryptedIteratorProvider.setData(encryptedPatientCards)
	syncIteratorEncryptionInspector()
})

watch(search, () => {
	const nameFilter = {
		operator: EDataFilterOperator.In,
		field: {name: search.value},
		active: search.value.length > 0,
	}
	const emailFilter = {
		operator: EDataFilterOperator.In,
		field: {email: search.value},
		active: search.value.length > 0
	}

	dataProvider.setFilter({
		operator: EDataFilterOperator.Or,
		field: [nameFilter, emailFilter],
		active: search.value.length > 0
	})
})

const rowActions: IKDatatableAction[] = [
	{
		label: 'Edit',
		icon: 'edit',
		iconOnly: true,
		type: 'primary',
		action: (row: TDataRow) => editRecord(row)
	},
	{
		label: 'Delete',
		icon: 'trash',
		iconOnly: true,
		type: 'danger',
		action: (row: TDataRow) => deleteRecord(row)
	}
]

const bulkActions: IKDatatableAction[] = [
	{
		label: 'Delete Selected',
		icon: 'trash',
		iconOnly: true,
		type: 'danger',
		action: (selectedRows: TDataRow[]) => console.log('Bulk delete:', selectedRows)
	},
	{
		label: 'Edit Selected',
		icon: 'edit',
		iconOnly: true,
		type: 'primary',
		action: (selectedRows: TDataRow[]) => console.log('Bulk edit:', selectedRows)
	}
]

function editRecord(row: TDataRow){
	console.log('Edit clicked', row)
}
function deleteRecord(row: TDataRow){
	console.log('Delete clicked', row)
}
</script>

<style lang="scss" scoped>
.iterator-card {
	margin-bottom: 0;
	height: 100%;
}
.data-id {
	font-family: monospace;
	color: var(--font-color-secondary);
}
.data-email {
	color: var(--primary-500);
}
.data-tag {
	background: var(--neutral-200, #f1f5f9);
	padding: 2px 6px;
	border-radius: 4px;
	font-size: 13px;
	color: var(--font-color-primary, #0f172a);
}
.data-secret {
	color: #ef4444;
	font-family: monospace;
	font-weight: 600;
}
.billing-amount {
	color: #059669;
	font-weight: 700;
	font-family: monospace;
	font-size: 14px;
}

.encryption-status-card {
	background: var(--surface-card, #ffffff);
	border: 1px solid var(--border-color-default, #e2e8f0);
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
		color: #dc2626;
		border: 1px solid rgba(239, 68, 68, 0.25);
	}
	&.badge-decrypted {
		background: rgba(16, 185, 129, 0.12);
		color: #059669;
		border: 1px solid rgba(16, 185, 129, 0.25);
	}
	&.badge-info {
		background: rgba(59, 130, 246, 0.12);
		color: #2563eb;
		border: 1px solid rgba(59, 130, 246, 0.25);
	}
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
</style>
