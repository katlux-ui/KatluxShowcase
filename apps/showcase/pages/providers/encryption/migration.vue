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
						template(#header) Key Rotation Architecture &amp; reencryptDataset
						p
							| Cryptographic compliance frameworks (PCI-DSS, NIST SP 800-57, HIPAA) mandate periodic rotation of data encryption keys.
							| The #[strong reencryptDataset] orchestrator coordinates safe, transactional in-place re-encryption without service downtime.
						ul.architecture-list
							li #[strong Keyring Multi-KID Resolution]: Seamlessly decrypts records encrypted with retired keys (e.g. #[code k2024], #[code k2025]) using historical key providers, and re-encrypts with the designated #[code targetKid] (e.g. #[code k2026]).
							li #[strong Cursor-Based Chunking]: Iterates over datasets in manageable batches (default 100 rows) with cooperative cancellation (#[code AbortSignal]) and automatic retry policies.
							li #[strong Conflict &amp; Hash Guards]: Detects concurrent record modifications during migration to avoid overwriting newer writes.
							li #[strong Mandatory AAD Envelope Binding]: Authenticates every migrated envelope with canonical field AAD (or custom #[code buildAad]) and #[code aad: true]. Legacy unbound envelopes can only be read in non-strict mode with #[code allowUnboundAadFallback: true] and are automatically upgraded to AAD-bound envelopes instead of regenerating unbound ciphertexts.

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

	KTabItem(title="API Reference")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) IMigrationSummary Interface
					pre.code-preview {{ apiInterfaceCode }}
</template>

<script lang="ts" setup>
import { ref, reactive, onMounted } from 'vue'
import type { IMigrationProgress } from '@katlux/providers'
import { useDemoCrypto } from '~/composables/useDemoCrypto'

const { createEphemeralKey } = useDemoCrypto()

const apiInterfaceCode = `interface IMigrationSummary {
    scannedRows: number
    migratedRows: number
    skippedRows: number
    conflictRows: number
    failedRows: Array<{ id: any; field: string; error: Error | string }>
    durationMs: number
    completed: boolean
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

.code-preview {
	background: var(--surface-secondary, #1f2937);
	color: var(--text-color-light, #f9fafb);
	padding: 1rem;
	border-radius: var(--border-radius-md, 6px);
	overflow-x: auto;
	font-size: 0.85rem;
}
</style>
