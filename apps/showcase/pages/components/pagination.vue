<template lang="pug">
h1 Pagination
p.api-description Use the #[code KPagination] component to navigate across pages of records, either connected directly to an #[code ADataProvider] or in standalone mode with two-way #[code v-model] binding.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Standalone Pagination" subtitle="Controlled page navigation with v-model and total items")
			template(#showcase)
				KGrid(direction="column" gap="1rem")
					.values
						span.label Active Page:
						span.value {{ standalonePage }}
						span.label Total Pages:
						span.value {{ Math.ceil(totalItems / pageSize) }}
					KPagination(
						v-model="standalonePage"
						:totalItems="totalItems"
						:pageSize="pageSize"
						:maxVisiblePages="7"
					)
			template(#code)
				CodeBlock
					pre(v-pre).
						KPagination(
						  v-model="page"
						  :totalItems="100"
						  :pageSize="10"
						  :maxVisiblePages="7"
						)

		ShowcaseViewer(title="Provider-Connected Pagination" subtitle="Synchronized directly with an ADataProvider instance")
			template(#showcase)
				KGrid(direction="column" gap="1rem")
					.values
						span.label Provider Page:
						span.value {{ dataProvider.currentPage }}
						span.label Total Rows:
						span.value {{ dataProvider.rowCount }}
					KPagination(:dataProvider="dataProvider" :maxVisiblePages="5")
			template(#code)
				CodeBlock
					pre(v-pre).
						const dataProvider = new CFlatClientDataProvider({ pageSize: 10 })
						dataProvider.setData(items)

						KPagination(:dataProvider="dataProvider" :maxVisiblePages="5")

		ShowcaseViewer(title="Encrypted Provider Pagination" subtitle="Navigating encrypted datasets with on-demand page-level decryption")
			template(#showcase)
				p.description Demonstrates navigating an encrypted financial ledger where balances, transaction amounts, and confidential audit hashes are stored encrypted with AES-GCM in memory (#[code allData]). As the user paginates with #[code KPagination], the provider lazily decrypts only the active page's records (#[code pageData]) while all other rows remain ciphertext.
				KGrid(direction="column" gap="16px")
					DemoCryptoNotice
					.encryption-status-card
						.status-header
							KIcon(iconname="lock" :width="18" :height="18")
							strong Zero-Trust Pagination Security Console
						.status-badges
							span.badge.badge-encrypted Total Ledger Rows: {{ encryptedLedgerRows.length }} (Encrypted)
							span.badge.badge-decrypted Active Page: {{ encryptedPaginationProvider.currentPage }} ({{ encryptedPaginationProvider.pageData?.length || 0 }} Rows Decrypted)
							span.badge.badge-info Dataset at Rest: {{ encryptedLedgerRows.length - (encryptedPaginationProvider.pageData?.length || 0) }} Rows (Remain Encrypted in Memory)
						.inspector-grid
							.inspector-box
								.inspector-title
									span Inactive Ledger Memory (from #[code allData])
									span.status-tag.tag-encrypted AES-GCM Ciphertext
								pre.inspector-code(tabindex="0") {{ sampleEncryptedPaginationRow }}
							.inspector-box
								.inspector-title
									span Active Page Row (Decrypted on Page {{ encryptedPaginationProvider.currentPage }})
									span.status-tag.tag-decrypted Decrypted Plaintext
								pre.inspector-code(tabindex="0") {{ sampleDecryptedPaginationRow }}
					.values
						span.label Active Page:
						span.value {{ encryptedPaginationProvider.currentPage }}
						span.label Total Pages:
						span.value {{ Math.ceil(encryptedPaginationProvider.rowCount / encryptedPaginationProvider.pageSize) }}
					KPagination(:dataProvider="encryptedPaginationProvider" :maxVisiblePages="5")
			template(#code)
				CodeBlock
					pre(v-pre).
						// 1. Setup client data provider with AES-GCM field encryption
						const provider = new CFlatClientDataProvider({
						  pageSize: 5,
						  encryption: {
						    enabled: true,
						    key: () => useAuth().getSessionKey(), // Obtain dynamically per session (never store in runtimeConfig.public)
						    fields: ['amount', 'secretHash']
						  }
						})
						await provider.setData(ledgerRecords)

						// 2. KPagination drives on-demand page decryption
						KPagination(:dataProvider="provider" :maxVisiblePages="5")

	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Attributes
				p.api-description Configure the #[code KPagination] component using these attributes.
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
							td #[code ADataProvider]
							td #[code undefined]
							td Optional data provider. When provided, automatically synchronizes with provider page and page size.
						tr
							td v-model / modelValue
							td #[code number]
							td #[code 1]
							td Active page number with two-way data binding.
						tr
							td v-model:currentPage / currentPage
							td #[code number]
							td #[code 1]
							td Explicit named prop for active page number.
						tr
							td v-model:pageSize / pageSize
							td #[code number]
							td #[code 10]
							td Number of items per page.
						tr
							td totalItems
							td #[code number]
							td #[code undefined]
							td Total record count (required for standalone mode when no #[code dataProvider] is supplied).
						tr
							td rowCountMeta
							td #[code IRowCountMeta | null]
							td #[code undefined]
							td Optional structured accuracy metadata (#[code accuracy], #[code verifiedCount], #[code upperBound], #[code hasMore], #[code refillCapped]). Automatically read from #[code dataProvider] when connected. When #[code accuracy === 'approximate'], hides the fixed Last button, labels totals as #[code N+], drives Next from #[code hasMore], and surfaces a Continue loading control when #[code refillCapped] is true.
						tr
							td maxVisiblePages
							td #[code number]
							td #[code 10]
							td Maximum number of visible numeric page buttons shown.
						tr
							td urlPageParam
							td #[code string]
							td #[code undefined]
							td Optional URL query parameter name to synchronize the active page with the router (emits page updates on URL navigation in controlled mode).

			KPanel
				template(#header) Events
				p.api-description Events emitted by the #[code KPagination] component.
				table.api-table
					thead
						tr
							th Name
							th Payload
							th Description
					tbody
						tr
							td update:modelValue
							td #[code (page: number)]
							td Emitted when active page changes.
						tr
							td update:currentPage
							td #[code (page: number)]
							td Emitted when active page changes.
						tr
							td update:pageSize
							td #[code (size: number)]
							td Emitted when page size changes.
						tr
							td change
							td #[code (page: number)]
							td Emitted when active page changes.
						tr
							td load-more
							td #[code ()]
							td Emitted when the user triggers Continue loading on a capped approximate refill (#[code rowCountMeta.refillCapped === true]).

			KPanel
				template(#header) Slots
				p.api-description Optional scoped slots for customizing approximate total badges and capped refill prompts.
				table.api-table
					thead
						tr
							th Name
							th Scope
							th Description
					tbody
						tr
							td total
							td #[code { rowCountMeta, isApproximate, verifiedCount, totalCountLabel }]
							td Customizes the approximate (#[code N+]) or exact total count label shown during approximate-to-exact transitions.
						tr
							td refill-capped
							td #[code { rowCountMeta, continueLoading }]
							td Customizes the Continue loading control shown when #[code rowCountMeta.refillCapped] is true.
</template>

<script lang="ts" setup>
import { ref, onMounted } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
import { useDemoCrypto } from '~/composables/useDemoCrypto'

const { getClientKey } = useDemoCrypto()

const standalonePage = ref(1)
const totalItems = ref(100)
const pageSize = ref(10)

const sampleData = Array.from({ length: 85 }, (_, i) => ({
	id: i + 1,
	name: `Item #${i + 1}`,
	category: `Category ${((i % 4) + 1)}`
}))

const dataProvider = new CFlatClientDataProvider({ pageSize: 10 })
dataProvider.setData(sampleData)

// Encrypted Pagination Ledger Provider
const encryptedLedgerRows = Array.from({ length: 50 }, (_, i) => ({
	id: i + 1,
	account: `ACC-${String(1000 + i * 17)}`,
	holder: ['Apex Global', 'Zenith Capital', 'Quantum Assets', 'Meridian Trust', 'Vanguard Prime'][i % 5],
	amount: `$${(120000 + i * 14500).toLocaleString()}.00`,
	secretHash: `0x${((i + 1) * 987654321).toString(16).padStart(16, '0')}`
}))

const encryptedPaginationProvider = new CFlatClientDataProvider({
	idKey: 'id',
	pageSize: 5,
	encryption: {
		enabled: true,
		key: () => getClientKey(),
		fields: ['amount', 'secretHash']
	}
})

const sampleEncryptedPaginationRow = ref('Encrypting in-memory ledger...')
const sampleDecryptedPaginationRow = ref('Decrypting active page slice...')

const syncPaginationEncryptionInspector = () => {
	const curPage = encryptedPaginationProvider.currentPage || 1
	const activeStart = (curPage - 1) * encryptedPaginationProvider.pageSize
	const sampleIdx = activeStart >= 10 ? 2 : 25

	const inactive = encryptedPaginationProvider.allData?.[sampleIdx]
	if (inactive) {
		sampleEncryptedPaginationRow.value = JSON.stringify({
			id: inactive.id,
			account: inactive.account,
			holder: inactive.holder,
			amount: inactive.amount,
			secretHash: inactive.secretHash
		}, null, 2)
	}
	const active = encryptedPaginationProvider.pageData?.[0]
	if (active) {
		sampleDecryptedPaginationRow.value = JSON.stringify({
			id: active.id,
			account: active.account,
			holder: active.holder,
			amount: active.amount,
			secretHash: active.secretHash
		}, null, 2)
	}
}

encryptedPaginationProvider.subscribe(() => {
	syncPaginationEncryptionInspector()
})

onMounted(async () => {
	await encryptedPaginationProvider.setData(encryptedLedgerRows)
	syncPaginationEncryptionInspector()
})
</script>

<style lang="scss" scoped>
.values {
	display: flex;
	gap: 8px;
	font-size: 14px;
	align-items: center;

	.label {
		color: var(--font-color-primary);
		font-weight: 600;
	}

	.value {
		color: var(--primary-500);
		font-family: monospace;
	}
}

.description {
	color: var(--font-color-secondary);
	font-size: 14px;
	margin-bottom: 12px;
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
