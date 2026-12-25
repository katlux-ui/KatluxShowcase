<template lang="pug">
h1 Datatable
p.api-description Use the KDatatable component to display tabulated data from a DataProvider, with support for filtering, sorting, bulk actions, and row actions.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		DatatableBasicAndBatchExamples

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
								pre.inspector-code(tabindex="0") {{ sampleEncryptedRow }}
							.inspector-box
								.inspector-title
									span Viewport Data (Row \#1 from #[code pageData])
									span.status-tag.tag-decrypted Decrypted Plaintext
								pre.inspector-code(tabindex="0") {{ sampleDecryptedRow }}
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
				p.description Demonstrates a server-side datatable over a Cloudflare-compatible stateless Nitro API (#[code /api/encryptedDataList]). The server holds 100 enterprise records with sensitive fields (#[code name], #[code email], #[code salary]) encrypted at rest with AES-256-GCM (#[code kdf: 'hkdf']) and indexed with #[code CSearchIndex(..., { kdfIterations: 100_000 })] to respect Cloudflare Workers' 100,000 WebCrypto PBKDF2 iteration limit (default is #[code 600,000] for browser E2EE). When filtering or searching, the stateless Cloudflare worker queries against HMAC-SHA256 blind indices and trigrams without decrypting records or persisting plaintext. The API returns encrypted page envelopes, which #[code CAPIFlatServerDataProvider] automatically decrypts on-the-fly for rendering in #[code KDatatable].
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
							span.badge.badge-cloudflare Cloudflare Worker: Stateless &amp; Lazy Hydrated
						.inspector-grid
							.inspector-box
								.inspector-title
									span Wire Payload (HTTP Response from #[code /api/encryptedDataList])
									span.status-tag.tag-encrypted AES-GCM Ciphertext
								pre.inspector-code(tabindex="0") {{ sampleServerWireRow }}
							.inspector-box
								.inspector-title
									span Client Viewport (Rendered #[code pageData[0]] in Datatable)
									span.status-tag.tag-decrypted Decrypted Plaintext
								pre.inspector-code(tabindex="0") {{ sampleServerDecryptedRow }}

					.disclosure-card
						.disclosure-header
							KIcon(iconname="info" :width="16" :height="16")
							strong Cryptographic Trust Model &amp; Blind Index Disclosure
						.disclosure-content
							p
								strong Trust Model Architecture: 
								| This demonstration showcases server-side blind indexing where the server evaluates HMAC-SHA256 blind indices and trigrams over encrypted records. In a true end-to-end zero-plaintext deployment, the client calculates HMAC search tokens locally using a client-held HMAC key and transmits only token hashes to the server (#[code rewriteEncryptedFilters]), ensuring the server never observes plaintext search terms over the wire.
							p
								strong Demo Keys Are Public: 
								| Plaintext is absent only at rest (the fixture stores ciphertext and blind-index tokens). This sandbox is not zero-knowledge: the server keeps the demo HMAC key and passphrase in memory and serves them to any visitor via #[code /api/demoCryptoSession]. They are public sandbox keys, not a production key-management pattern; use a KMS or authenticated key agreement in real apps.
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
									| Strictly recommended for genuinely high-entropy identifiers with dedicated, isolated HMAC keys (e.g., email address, random UUID, cryptographic token). Never index low-entropy enum fields or structured/bounded identifiers (e.g., national IDs, document numbers, SSNs, tax IDs, phone numbers) whose predictable formats are vulnerable to offline enumeration; keep those as unindexed AES-256-GCM ciphertext.

					KGrid(align="center")
						KTextbox(v-model="encryptedServerSearch" placeholder="Search encrypted name (3+ chars)..." showClear style="width: 320px;")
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
						    hmacKey: () => useAuth().getHmacIndexKey(), // Dedicated HMAC key for explicitly opted-in fields only
						    decryptOnSSR: false,
						    fields: ['name', 'email', 'salary'], // salary remains pure randomized AEAD ciphertext (unindexed)
						    blindIndexFields: ['name', 'email'],
						    trigramFields: ['name', 'email'],
						    kdf: 'hkdf',
						    kdfIterations: 100_000 // Edge/Cloudflare Workers cap PBKDF2 at 100,000 iterations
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
		DatatableApiReferenceTab
</template>

<script lang="ts" setup>
import { ref, watch, onMounted } from 'vue'
import { CAPIFlatServerDataProvider, CFlatClientDataProvider, EDataFilterOperator, ECacheStrategy } from '@katlux/providers'
import type { IDataResult } from '@katlux/providers'
import { useDemoCrypto } from '~/composables/useDemoCrypto'
import { generateEncryptedEmployeeRows } from '~/data/datatableExamples'
import DatatableBasicAndBatchExamples from '~/components/examples/datatable/DatatableBasicAndBatchExamples.vue'
import DatatableApiReferenceTab from '~/components/examples/datatable/DatatableApiReferenceTab.vue'

const { getClientKey } = useDemoCrypto()

const encryptedRowsData = generateEncryptedEmployeeRows()

const encryptedDataProvider = new CFlatClientDataProvider({
	idKey: 'id',
	pageSize: 10,
	encryption: {
		enabled: true,
		key: () => getClientKey(),
		fields: ['salary', 'secretCode']
	}
})

const activePageRowsCount = ref(0)
const inactiveSampleIndex = ref(45)
const sampleEncryptedRow = ref('Encrypting in-memory rows...')
const sampleDecryptedRow = ref('Decrypting visible page slice...')

const syncEncryptionInspector = () => {
	activePageRowsCount.value = encryptedDataProvider.pageData?.length || 0
	const sampleIdx = 45
	inactiveSampleIndex.value = sampleIdx

	const inactive = encryptedDataProvider.allData?.[sampleIdx]
	if (inactive) {
		sampleEncryptedRow.value = JSON.stringify({
			id: inactive.id,
			name: inactive.name,
			salary: inactive.salary,
			secretCode: inactive.secretCode
		}, null, 2)
	}

	const active = encryptedDataProvider.pageData?.[0]
	if (active) {
		sampleDecryptedRow.value = JSON.stringify({
			id: active.id,
			name: active.name,
			salary: active.salary,
			secretCode: active.secretCode
		}, null, 2)
	}
}

encryptedDataProvider.subscribe(() => {
	syncEncryptionInspector()
})

const serverDemoKey = ref('')
const serverDemoHmacKey = ref('')
let serverDemoSessionPromise: Promise<{ key: string; hmacKey: string }> | null = null

const ensureServerDemoSession = async (): Promise<{ key: string; hmacKey: string }> => {
	if (serverDemoKey.value && serverDemoHmacKey.value) {
		return { key: serverDemoKey.value, hmacKey: serverDemoHmacKey.value }
	}
	if (typeof window === 'undefined' || typeof $fetch !== 'function') {
		return { key: '', hmacKey: '' }
	}
	if (!serverDemoSessionPromise) {
		serverDemoSessionPromise = $fetch<{ key: string; hmacKey: string }>('/api/demoCryptoSession')
			.then((session) => {
				if (session?.key) {
					serverDemoKey.value = session.key
				}
				if (session?.hmacKey) {
					serverDemoHmacKey.value = session.hmacKey
				}
				return { key: serverDemoKey.value, hmacKey: serverDemoHmacKey.value }
			})
			.catch(() => ({ key: '', hmacKey: '' }))
	}
	return serverDemoSessionPromise
}

const ensureServerDemoKey = async (): Promise<string> => (await ensureServerDemoSession()).key
const ensureServerDemoHmacKey = async (): Promise<string> => (await ensureServerDemoSession()).hmacKey

onMounted(async () => {
	await ensureServerDemoSession()
	if (serverSideEncryptedDataProvider.rowCount === undefined) {
		await serverSideEncryptedDataProvider.refresh(true)
	}
	await encryptedDataProvider.setData(encryptedRowsData)
	syncEncryptionInspector()
})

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
		key: () => ensureServerDemoKey(),
		hmacKey: () => ensureServerDemoHmacKey(),
		decryptOnSSR: false,
		fields: ['name', 'email', 'salary'],
		blindIndexFields: ['name', 'email'],
		trigramFields: ['name', 'email'],
		kdf: 'hkdf',
		kdfIterations: 100_000
	}
})
serverSideEncryptedDataProvider.setAPIUrl('/api/encryptedDataList')

serverSideEncryptedDataProvider.requestProvider.onDataReceived<IDataResult>((data) => {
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
			id: firstDec.id,
			name: firstDec.name,
			email: firstDec.email,
			role: firstDec.role,
			salary: firstDec.salary
		}, null, 2)
	}
	if (serverSideEncryptedDataProvider.rowCount !== undefined) {
		encryptedServerFilteredCount.value = serverSideEncryptedDataProvider.rowCount
	}
})

watch(encryptedServerSearch, (query) => {
	const q = query?.trim()
	if (!q) {
		serverSideEncryptedDataProvider.setFilter(null)
	} else if (q.length >= 3) {
		serverSideEncryptedDataProvider.setFilter({
			operator: EDataFilterOperator.In,
			field: { name: q },
			active: true
		})
	}
})
</script>

<style lang="scss" scoped>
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
		background: var(--error-color-light);
		color: var(--red-900);
		border: 1px solid var(--red-300);
	}
	&.badge-decrypted {
		background: var(--success-color-light);
		color: var(--green-900);
		border: 1px solid var(--green-300);
	}
	&.badge-info {
		background: var(--info-color-light);
		color: var(--blue-900);
		border: 1px solid var(--blue-300);
	}
	&.badge-cloudflare {
		background: var(--warning-color-light);
		color: var(--yellow-900);
		border: 1px solid var(--yellow-300);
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
.salary-cell {
	color: var(--green-800, #166534);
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
		color: var(--cyan-700);
		margin-bottom: 8px;
	}

	.disclosure-content {
		p { margin: 0 0 6px 0; }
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
			li { margin-bottom: 4px; }
		}
	}
}
</style>
