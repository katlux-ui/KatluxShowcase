<template lang="pug">
h1 Re-encryption &amp; Dataset Migration
p.api-description Zero-downtime cryptographic key rotation and background dataset migration utility. Re-encrypts legacy ciphertext envelopes from historical keys across a multi-KID keyring to modern target keys with cursor pagination and progress telemetry.

p
	NuxtLink(to="/providers/classes/CKeyManager") 🔑 CKeyManager
	|  · 
	NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") 🔒 CWebCryptoEncryptionProvider
	|  · 
	NuxtLink(to="/providers/encryption/key-pinning") 📌 Key Pinning

KTabs
	KTabItem(title="Interactive Demo" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KGrid(direction="column" gap="1.5rem")
					KPanel
						template(#header) Key Rotation Architecture &amp; Alpha Format Migration Policy
						p
							| Katlux encryption formats are #[strong not frozen during @alpha] and may evolve between alpha releases (such as KDF defaults, AAD binding requirements, or blind-index framing).
							| Every release that changes the encrypted data format is flagged with #[code [Encryption Format]] in #[code CHANGELOG.md] and ships with self-describing envelope metadata plus a supported, tested #[strong reencryptDataset] / #[strong reencryptBatch] migration path.
						ul.architecture-list
							li #[strong Self-Describing Envelope Metadata]: Stored envelopes carry #[code alg], #[code kid], KDF parameters (#[code kdf], #[code iter], #[code salt]), and AAD metadata (#[code aad], #[code aadScheme]), alongside blind-index version/scheme columns (#[code *_bidx_version], #[code *_bidx_scheme]).
							li #[strong Keyring Multi-KID Resolution]: Seamlessly decrypts records encrypted with retired keys (e.g. #[code k2024], #[code k2025]) using historical key providers, and re-encrypts with the designated #[code targetKid] (e.g. #[code k2026]).
							li #[strong Cursor-Based Chunking &amp; Dry-Run]: Validates keys and KDF bounds with #[code dryRun: true] first, then iterates in bounded batches (default 100 rows) with cooperative #[code AbortSignal] cancellation, checkpoint cursors, and retry policies.
							li #[strong Conflict &amp; Hash Guards]: Detects concurrent record modifications via #[code versionField] and #[code refetchRow] to avoid overwriting newer writes.
							li #[strong Mandatory AAD Envelope Binding]: Authenticates every migrated envelope with canonical field AAD (or custom #[code buildAad]), #[code aad: true], and #[code aadScheme]. Legacy unbound envelopes can only be read in non-strict mode with #[code allowUnboundAadFallback: true] and are automatically upgraded to AAD-bound envelopes instead of regenerating unbound ciphertexts.

					KPanel
						template(#header) Live Migration Sandbox
						DemoCryptoNotice
						KGrid(direction="column" gap="1rem")
							KGrid(:columns="3" gap="1rem")
								KTextbox(v-model="sourceKid" label="Source Key ID (Legacy)" :disabled="true")
								KTextbox(v-model="targetKid" label="Target Key ID (Modern)" :disabled="true")
								KTextbox(v-model="batchSize" label="Batch Chunk Size" type="number")

							KGrid(align="center" gap="0.75rem")
								KButton(@click="handleRunMigration" type="primary" :disabled="isMigrating || isCompleted") 🚀 Run Dataset Migration
								KButton(@click="handleResetDataset" type="default" :disabled="isMigrating") 🔄 Reset Mock Dataset

							KPanel(v-if="isMigrating || isCompleted")
								template(#header) Migration Telemetry
								.telemetry-dashboard
									.telemetry-card
										span.metric-label Scanned:
										span.metric-val {{ progress.scannedRows }} / {{ mockRows.length }}
									.telemetry-card
										span.metric-label Migrated:
										span.metric-val.success {{ progress.migratedRows }}
									.telemetry-card
										span.metric-label Skipped:
										span.metric-val {{ progress.skippedRows }}
									.telemetry-card
										span.metric-label Duration:
										span.metric-val {{ progress.durationMs }}ms

							KPanel
								template(#header) Dataset Records &amp; Ciphertext Envelope Inspection
								.dataset-table-wrapper
									table.data-table
										thead
											tr
												th ID
												th Employee
												th Encrypted Salary (Envelope)
												th Key ID (KID)
												th Decrypted Plaintext
										tbody
											tr(v-for="row in mockRows" :key="row.id")
												td {{ row.id }}
												td {{ row.name }}
												td
													code.cipher-snippet {{ row.salaryEnvelope.slice(0, 24) }}...
												td
													span(:class="['kid-pill', row.currentKid === targetKid ? 'migrated' : 'legacy']") {{ row.currentKid }}
												td.plaintext-cell {{ row.decryptedSalary || '(Encrypted)' }}

			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import { reencryptDataset } from '@katlux/providers'

						// Define keyring containing legacy and newly rotated target key from KMS / env
						const keyring = {
						    k2025: process.env.LEGACY_KEY_2025!,
						    k2026: process.env.CURRENT_KEY_2026!
						}

						// Execute dataset re-encryption orchestrator
						const summary = await reencryptDataset({
						    keyring,
						    targetKid: 'k2026',
						    encryptedFields: ['salaryEnvelope'],
						    batchSize: 50,
						    fetchBatch: async (cursor, limit) => {
						        const { rows, nextCursor } = await db.fetchPage(cursor, limit)
						        return { rows, nextCursor }
						    },
						    updateRow: async (rowId, patch) => {
						        await db.update(rowId, patch)
						        return true
						    },
						    onProgress: (progress) => {
						        console.log(`Migrated ${progress.migratedRows}/${progress.scannedRows}`)
						    }
						})

	KTabItem(title="Migrating Between Katlux Versions")
		ShowcaseViewer
			template(#showcase)
				KGrid(direction="column" gap="1.5rem")
					KPanel
						template(#header) Alpha Format Evolution Policy &amp; Changelog Convention
						p
							| During the #[code @alpha] release channel, the Katlux encrypted envelope (#[code IEncryptedPayload]), KDF iteration defaults, AAD scheme, streaming framing header, and blind-index token format are #[strong not frozen] and may change between alpha releases.
						ul.architecture-list
							li #[strong Release Flagging Convention]: Every release in #[code CHANGELOG.md] that alters the encrypted data format is tagged with #[code [Encryption Format]] and documents what changed, backward-readability guarantees, and the upgrade recipe.
							li #[strong Guaranteed Upgrade Path]: Every format change preserves the metadata needed to decrypt older alpha ciphertexts and provides a tested migration path through #[code reencryptDataset], #[code reencryptBatch], and #[code CKeyManager].

					KPanel
						template(#header) Envelope &amp; Search-Index Metadata for Migration
						.metadata-list
							.metadata-item
								.metadata-field #[code alg]
								.metadata-detail Cipher algorithm (#[code AES-GCM], #[code AES-CBC-256+HMAC-SHA-256], hybrid) — identifies source cipher; #[code reencryptDataset] upgrades persisted rows to #[code AES-GCM].
							.metadata-item
								.metadata-field #[code kid]
								.metadata-detail Key identifier (e.g. #[code alpha-0.2], #[code k2026]) — routes decryption through historical #[code keyring] entries (omitted #[code kid] resolves to #[code default]).
							.metadata-item
								.metadata-field #[code kdf], #[code iter], #[code salt]
								.metadata-detail Key derivation strategy, PBKDF2 rounds, Base64 salt — re-derives legacy rounds (e.g. #[code 310,000] or #[code kdf: 'none']) and upgrades to #[code 600,000] rounds with fresh salt.
							.metadata-item
								.metadata-field #[code aad], #[code aadScheme]
								.metadata-detail AEAD AAD flag and scheme (#[code canonical-field-v1], #[code request-context-v1], #[code explicit]) — legacy unbound envelopes require #[code allowUnboundAadFallback: true] and upgrade to #[code aad: true] + #[code aadScheme].
							.metadata-item
								.metadata-field #[code *_bidx_version], #[code *_bidx_scheme]
								.metadata-detail Blind-index and trigram token version &amp; framing/normalization scheme — #[code isFieldBlindIndexStale()] detects #[code unversioned] or #[code legacy-unframed] rows for re-tokenization.

					KPanel
						template(#header) Step-by-Step Version Upgrade Checklist
						ol.architecture-list
							li #[strong 1. Retain Historical Keys]: Keep legacy decryption keys in #[code keyring] alongside #[code targetKid], and keep previous HMAC keys as #[code status: 'search-only'] in #[code IBlindIndexKeyring].
							li #[strong 2. Dry-Run First]: Execute #[code reencryptDataset({ dryRun: true, allowUnboundAadFallback: true, ... })] to verify keys, KDF bounds, AAD contexts, and #[code tokenVersion] with zero writes.
							li #[strong 3. Cursor-Resumable Batch Migration]: Persist #[code progress.checkpoint.lastProcessedId] in #[code onProgress], pass #[code cursor] to resume after interruptions or #[code AbortSignal], and configure #[code versionField] + #[code refetchRow] for optimistic concurrency conflict resolution.
							li #[strong 4. Re-Tokenize Blind Indexes &amp; Flush Client Caches]: Supply an explicit #[code tokenVersion] (#[code persistScheme] defaults to #[code true]) to upgrade #[code *_bidx] / #[code *_trigrams] columns and stamp #[code *_bidx_scheme] so query-time scheme checks (#[code ERR_BIDX_SCHEME_MISSING] / #[code ERR_BIDX_SCHEME_UNKNOWN] / #[code ERR_BIDX_SCHEME_MISMATCH]) pass; call #[code RequestQueue.flushAll()] before retiring old request keys, and evict stale client caches (#[code CIndexedDBCache.getInstance().removeByPrefix('')]).
							li #[strong 5. Retire Legacy Keys]: Once #[code summary.completed &amp;&amp; summary.failedRows.length === 0], remove #[code search-only] HMAC keys and retired encryption keys.

			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import {
						    reencryptDataset,
						    CKeyManager,
						    type IBlindIndexKeyring
						} from '@katlux/providers'

						// 1. Keep previous-alpha keys in keyring alongside the new target key
						const dataKeyring = {
						    default: process.env.LEGACY_ALPHA_01_KEY!,
						    'alpha-0.2': process.env.LEGACY_ALPHA_02_KEY!,
						    'k-current': process.env.CURRENT_KEY_2026!
						}

						const blindIndexKeyring: IBlindIndexKeyring = {
						    activeKid: 'bidx-v3',
						    keys: {
						        'bidx-v1': { key: legacyHmacV1, status: 'search-only' },
						        'bidx-v3': { key: currentHmacV3, status: 'active' }
						    }
						}

						// 2. Dry-run validation before writing
						const dryRun = await reencryptDataset({
						    targetKid: 'k-current',
						    keyring: dataKeyring,
						    encryptedFields: ['email', 'ssn'],
						    baseAad: 'users',
						    allowUnboundAadFallback: true,
						    blindIndex: {
						        fields: ['email'],
						        trigramFields: ['email'],
						        keyring: blindIndexKeyring,
						        version: 'v3',
						        versionTag: 'v3',
						        persistScheme: true
						    },
						    staleTokenVersions: ['unversioned', 'v1', 'v2'],
						    dryRun: true,
						    fetchBatch: (cursor, limit) => db.fetchUsers(cursor, limit),
						    updateRow: async () => true
						})

						if (!dryRun.success) throw new Error('Dry-run validation failed')

						// 3. Cursor-resumable production migration with CAS conflict retries
						const summary = await reencryptDataset({
						    targetKid: 'k-current',
						    keyring: dataKeyring,
						    encryptedFields: ['email', 'ssn'],
						    baseAad: 'users',
						    allowUnboundAadFallback: true,
						    blindIndex: {
						        fields: ['email'],
						        trigramFields: ['email'],
						        keyring: blindIndexKeyring,
						        version: 'v3',
						        versionTag: 'v3',
						        persistScheme: true
						    },
						    staleTokenVersions: ['unversioned', 'v1', 'v2'],
						    cursor: savedCheckpointCursor,
						    batchSize: 100,
						    versionField: 'updatedAt',
						    maxRetries: 3,
						    fetchBatch: (cursor, limit) => db.fetchUsers(cursor, limit),
						    refetchRow: (id) => db.findUserById(id),
						    updateRow: (id, patch, expectedVersion) => db.compareAndSwap(id, patch, expectedVersion),
						    onProgress: async (p) => {
						        await checkpointStore.save(p.checkpoint)
						    }
						})

	KTabItem(title="API Reference")
		ShowcaseViewer
			template(#showcase)
				KGrid(direction="column" gap="1.5rem")
					KPanel
						template(#header) Envelope &amp; Migration Contracts
						pre.code-preview {{ apiInterfaceCode }}
</template>

<script lang="ts" setup>
import { ref, reactive, onMounted } from 'vue'
import type { IMigrationProgress } from '@katlux/providers'
import { useDemoCrypto } from '~/composables/useDemoCrypto'

const { createEphemeralKey } = useDemoCrypto()

const apiInterfaceCode = `interface IEncryptedPayload {
    __encrypted: true
    ciphertext: string
    alg: TEncryptionAlgorithm
    iv?: string
    salt?: string
    kdf?: string
    iter?: number
    tag?: string
    kid?: string
    aad?: boolean
    aadScheme?: 'canonical-field-v1' | 'request-context-v1' | 'explicit' | string
}

interface IMigrationSummary {
    success: boolean
    scannedRows: number
    migratedRows: number
    skippedRows: number
    conflictRows: number
    lastProcessedCursor?: string | number
    failedRows?: Array<{ id: any; field: string; error: Error | string }>
    failedRowIds?: Array<string | number>
    durationMs: number
    completed: boolean
    aborted?: boolean
}`

interface IMockRow {
	id: number
	name: string
	rawSalary: string
	salaryEnvelope: string
	currentKid: string
	decryptedSalary: string
}

const sourceKid = ref('k2025')
const targetKid = ref('k2026')
const batchSize = ref(2)
const isMigrating = ref(false)
const isCompleted = ref(false)

const progress = reactive({
	scannedRows: 0,
	migratedRows: 0,
	skippedRows: 0,
	durationMs: 0
})

// Lazily populated strictly in browser memory on mount via useDemoCrypto()
const keyring: Record<string, string> = {}

const mockRows = ref<IMockRow[]>([])

async function initMockDataset() {
	if (!keyring.k2025) keyring.k2025 = createEphemeralKey()
	if (!keyring.k2026) keyring.k2026 = createEphemeralKey()
	const initialData = [
		{ id: 1, name: 'Alice Smith', rawSalary: '$145,000' },
		{ id: 2, name: 'Bob Jones', rawSalary: '$110,000' },
		{ id: 3, name: 'Carol White', rawSalary: '$165,000' },
		{ id: 4, name: 'David Miller', rawSalary: '$98,000' },
		{ id: 5, name: 'Eve Davis', rawSalary: '$180,000' }
	]

	const legacyProvider = new CWebCryptoEncryptionProvider(undefined, {
		keys: keyring,
		activeKid: 'k2025'
	})

	const rows: IMockRow[] = []
	for (const item of initialData) {
		const encrypted = await legacyProvider.encrypt(item.rawSalary, { kid: 'k2025', aad: `salary:${item.id}` })
		const envelopeStr = typeof encrypted === 'string' ? encrypted : JSON.stringify(encrypted)
		rows.push({
			id: item.id,
			name: item.name,
			rawSalary: item.rawSalary,
			salaryEnvelope: envelopeStr,
			currentKid: 'k2025',
			decryptedSalary: item.rawSalary
		})
	}

	mockRows.value = rows
	isCompleted.value = false
	progress.scannedRows = 0
	progress.migratedRows = 0
	progress.skippedRows = 0
	progress.durationMs = 0
}

async function handleRunMigration() {
	isMigrating.value = true
	const startTime = Date.now()

	try {
		const targetProvider = new CWebCryptoEncryptionProvider(undefined, {
			keys: keyring,
			activeKid: targetKid.value
		})

		// Use the official reencryptDataset function
		await reencryptDataset<IMockRow>({
			keyring,
			targetKid: targetKid.value,
			encryptedFields: ['salaryEnvelope'],
			buildAad: (row) => `salary:${row.id}`,
			batchSize: Number(batchSize.value) || 2,
			fetchBatch: async (cursor: string | number | undefined, limit: number) => {
				const startIdx = Number(cursor) || 0
				const slice = mockRows.value.slice(startIdx, startIdx + limit)
				const nextCursor = startIdx + limit < mockRows.value.length ? startIdx + limit : undefined
				return { rows: slice, nextCursor }
			},
			updateRow: async (rowId: string | number, patch: Partial<IMockRow>, _expectedVersion: unknown) => {
				// Simulate batch write delay
				await new Promise(r => setTimeout(r, 60))
				const found = mockRows.value.find(r => r.id === Number(rowId))
				if (found) {
					Object.assign(found, patch)
					found.currentKid = targetKid.value
					try {
						const parsed = typeof found.salaryEnvelope === 'string' ? JSON.parse(found.salaryEnvelope) : found.salaryEnvelope
						found.decryptedSalary = String(await targetProvider.decrypt(parsed, { aad: `salary:${found.id}` }))
					} catch { /* ignore decrypt preview failures for incompatible rows */ }
					return true
				}
				return false
			},
			onProgress: (p: IMigrationProgress) => {
				progress.scannedRows = p.scannedRows
				progress.migratedRows = p.migratedRows
				progress.skippedRows = p.skippedRows
				progress.durationMs = Date.now() - startTime
			}
		})

		progress.durationMs = Date.now() - startTime
		isCompleted.value = true
	} catch (err: unknown) {
		console.error('Migration failed:', err)
	} finally {
		isMigrating.value = false
	}
}

function handleResetDataset() {
	initMockDataset()
}

onMounted(() => {
	initMockDataset()
})
</script>

<style lang="scss" scoped>
.architecture-list {
	margin-top: var(--spacing-sm, 0.5rem);
	padding-left: 1.25rem;

	li {
		margin-bottom: var(--spacing-xs, 0.25rem);
	}
}

.telemetry-dashboard {
	display: flex;
	gap: 1rem;
	flex-wrap: wrap;

	.telemetry-card {
		flex: 1;
		min-width: 120px;
		background: var(--surface-secondary, #f3f4f6);
		padding: 0.75rem 1rem;
		border-radius: var(--border-radius-md, 6px);
		display: flex;
		flex-direction: column;
		gap: 0.25rem;

		.metric-label {
			font-size: 0.8rem;
			color: var(--text-color-secondary, #6b7280);
			text-transform: uppercase;
			font-weight: 600;
		}

		.metric-val {
			font-size: 1.25rem;
			font-weight: bold;
			color: var(--text-color, #1f2937);

			&.success {
				color: var(--k-color-success, #10b981);
			}
		}
	}
}

.dataset-table-wrapper {
	overflow-x: auto;
}

.data-table {
	width: 100%;
	border-collapse: collapse;
	font-size: 0.875rem;

	th, td {
		padding: 0.5rem 0.75rem;
		border-bottom: 1px solid var(--border-color, #e5e7eb);
		text-align: left;
	}

	th {
		background: var(--surface-secondary, #f9fafb);
		font-weight: 600;
	}

	.cipher-snippet {
		font-family: monospace;
		font-size: 0.8rem;
		background: var(--surface-secondary, #f3f4f6);
		padding: 2px 4px;
		border-radius: 4px;
	}

	.kid-pill {
		display: inline-block;
		padding: 2px 8px;
		border-radius: 9999px;
		font-size: 0.75rem;
		font-weight: 600;

		&.legacy {
			background: rgba(245, 158, 11, 0.15);
			color: var(--k-color-warning, #d97706);
		}

		&.migrated {
			background: rgba(16, 185, 129, 0.15);
			color: var(--k-color-success, #059669);
		}
	}

	.plaintext-cell {
		font-weight: 500;
		color: var(--text-color, #111827);
	}
}

.metadata-list {
	display: flex;
	flex-direction: column;
	gap: var(--gap-sm, 0.5rem);

	.metadata-item {
		display: grid;
		grid-template-columns: minmax(180px, 240px) 1fr;
		gap: var(--gap-md, 0.75rem);
		padding: var(--spacing-sm, 0.5rem) var(--spacing-md, 0.75rem);
		border: 1px solid var(--border-color, #e5e7eb);
		border-radius: var(--border-radius-md, 6px);
		background: var(--surface-secondary, #f9fafb);
		font-size: 0.875rem;
		align-items: start;
	}

	.metadata-field {
		font-weight: 600;
	}
}

.code-preview {
	background: var(--surface-secondary, #1f2937);
	color: var(--text-color-light, #f9fafb);
	padding: 1rem;
	border-radius: var(--border-radius-md, 6px);
	overflow-x: auto;
	font-size: 0.85rem;
}
</style>
