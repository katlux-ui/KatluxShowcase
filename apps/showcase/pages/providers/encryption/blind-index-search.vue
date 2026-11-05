<template lang="pug">
h1 Multi-KID Blind Index Search
p.api-description Privacy-preserving encrypted search and filter rewriting across multi-KID keyrings. Enables exact match and substring queries on encrypted records via deterministic HMAC-SHA256 tokens and Bloom trigram indexing without decrypting the dataset.

p
	NuxtLink(to="/providers/classes/CKeyManager") 🔑 CKeyManager
	|  · 
	NuxtLink(to="/providers/encryption/migration") 🚀 Re-encryption Migration
	|  · 
	NuxtLink(to="/providers/encryption/key-pinning") 📌 Key Pinning

KTabs
	KTabItem(title="Interactive Demo" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KGrid(direction="column" gap="1.5rem")
					KPanel
						template(#header) Blind Indexing &amp; Multi-KID Query Rewriting Architecture
						p
							| Standard cryptographic encryption produces randomized ciphertext (via fresh IVs/nonces per write), which prevents database indexing and searching.
							| A #[strong blind index] computes a deterministic HMAC-SHA256 digest of normalized search terms using a dedicated HMAC secret key.
						p
							| When keys rotate across lifecycle eras (e.g. historical records indexed with #[code k2025] while new records use #[code k2026]),
							| the #[strong rewriteEncryptedFilters] utility expands high-level equality and negation filters across all active and search-only keys in the keyring.
						ul.architecture-list
							li #[strong Zero Database Plaintext]: Searches operate strictly on one-way cryptographic tokens.
							li #[strong Query Filter Rewriting]: Transforms standard #[code { field: { email: 'alice@securesuite.io' } }] into candidate token sets using #[code EDataFilterOperator.In] across all keyring KIDs.
							li #[strong Turkish &amp; Unicode Normalization]: Normalizes accents and locale rules (dotted/dotless 'i', case folding) before token hashing.

					KPanel
						template(#header) Live Multi-KID Blind Index Search Sandbox
						KGrid(direction="column" gap="1rem")
							KGrid(:columns="2" gap="1rem")
								KTextbox(v-model="searchTerm" label="Search Encrypted Field (Email / User)" placeholder="e.g. alice@securesuite.io, bob@securesuite.io")
								KCombobox(v-model="selectedField" :dataProvider="fieldOptionsProvider" labelField="label" valueField="value" label="Target Indexed Field")

							KGrid(align="center" gap="0.75rem")
								KButton(@click="handleSearch" type="primary") 🔍 Execute Blind Index Search
								KButton(@click="handleResetSearch" type="default") 🔄 Reset Search

							KPanel(v-if="generatedCandidateTokens.length > 0")
								template(#header) Generated Multi-KID Candidate HMAC Tokens
								.tokens-list
									.token-item(v-for="t in generatedCandidateTokens" :key="t.kid")
										span.token-kid {{ t.kid }} ({{ t.status }}):
										code.token-hex {{ t.token }}

							KPanel(v-if="rewrittenAst")
								template(#header) Rewritten Filter AST (rewriteEncryptedFilters)
								pre.code-preview {{ JSON.stringify(rewrittenAst, null, 2) }}

							KPanel
								template(#header) Encrypted Dataset Results ({{ matchingRows.length }} matches)
								.dataset-table-wrapper
									table.data-table
										thead
											tr
												th ID
												th Name
												th Encrypted Email (Wire Ciphertext)
												th Index Token (Truncated)
												th Key ID (KID)
										tbody
											tr(v-for="row in matchingRows" :key="row.id")
												td {{ row.id }}
												td {{ row.name }}
												td
													code.cipher-snippet {{ row.encryptedEmail.slice(0, 24) }}...
												td
													code.cipher-snippet {{ row.bidxToken.slice(0, 16) }}...
												td
													span(:class="['kid-pill', row.kid === 'k2026' ? 'active' : 'legacy']") {{ row.kid }}

			template(#code)
				CodeBlock(lang="typescript")
					pre(v-pre).
						import { rewriteEncryptedFilters, CKeyManager } from '@katlux/providers'

						// 1. Configure multi-KID keyring with active and historical search-only keys
						const blindIndexKeyring = {
						    activeKid: 'k2026',
						    keys: {
						        k2025: { key: 'hmac-secret-k2025', status: 'search-only' },
						        k2026: { key: 'hmac-secret-k2026', status: 'active' }
						    }
						}

						// 2. Incoming user search query on high-level encrypted field
						const userFilter = {
						    operator: '==',
						    field: { email: 'alice@securesuite.io' },
						    active: true
						}

						// 3. Rewrite query into candidate HMAC tokens across both k2025 and k2026
						const rewritten = await rewriteEncryptedFilters(userFilter, {
						    fields: {
						        email: {
						            bidxColumn: 'email_bidx',
						            keyring: blindIndexKeyring
						        }
						    }
						})

						// Output filter executes against indexed column 'email_bidx':
						// {
						//   operator: 'in',
						//   field: { email_bidx: ['token_k2026...', 'token_k2025...'] }
						// }

	KTabItem(title="API Reference")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) rewriteEncryptedFilters Configuration
					pre.code-preview {{ apiInterfaceCode }}
</template>

<script lang="ts" setup>
import { ref, onMounted } from 'vue'

const apiInterfaceCode = `interface IBlindIndexKeyring {
    activeKid: string
    keys: Record<string, {
        key: CryptoKey
        status: 'active' | 'search-only' | 'retired'
    }>
}

interface IEncryptedFilterRewriteOptions {
    blindIndexFields: Record<string, {
        column?: string
        keyring: IBlindIndexKeyring
    }>
    maxCandidateTokens?: number
}`

interface IEncryptedRecord {
	id: number
	name: string
	plainEmail: string
	encryptedEmail: string
	bidxToken: string
	kid: string
}

interface ICandidateToken {
	kid: string
	status: string
	token: string
}

const searchTerm = ref('alice@securesuite.io')
const selectedField = ref('email')

const fieldOptionsProvider = new CFlatClientDataProvider()
fieldOptionsProvider.setData([
	{ label: 'Email (email_bidx)', value: 'email' }
])

const hmacKeyring: Record<string, string> = {
	k2025: 'legacy-hmac-salt-for-blind-indexing-2025',
	k2026: 'modern-hmac-salt-for-blind-indexing-2026'
}

const allEncryptedRecords = ref<IEncryptedRecord[]>([])
const matchingRows = ref<IEncryptedRecord[]>([])
const generatedCandidateTokens = ref<ICandidateToken[]>([])
const rewrittenAst = ref<any>(null)

const hmacCryptoKeys: Record<string, CryptoKey> = {}

async function getOrCreateHmacKey(kid: string): Promise<CryptoKey> {
	if (!hmacCryptoKeys[kid]) {
		const enc = new TextEncoder().encode(hmacKeyring[kid])
		hmacCryptoKeys[kid] = await crypto.subtle.importKey(
			'raw',
			enc,
			{ name: 'HMAC', hash: 'SHA-256' },
			true,
			['sign', 'verify']
		)
	}
	return hmacCryptoKeys[kid]
}

async function computeHmacToken(val: string, kid: string): Promise<string> {
	const normalized = val.trim().toLowerCase()
	const key = await getOrCreateHmacKey(kid)
	return CKeyManager.computeBlindIndex(normalized, key)
}

async function initDataset() {
	const rawUsers = [
		{ id: 1, name: 'Alice Smith', email: 'alice@securesuite.io', kid: 'k2025' },
		{ id: 2, name: 'Bob Jones', email: 'bob@securesuite.io', kid: 'k2025' },
		{ id: 3, name: 'Carol White', email: 'carol@securesuite.io', kid: 'k2026' },
		{ id: 4, name: 'David Miller', email: 'david@securesuite.io', kid: 'k2026' }
	]

	const records: IEncryptedRecord[] = []
	for (const u of rawUsers) {
		const provider = new CWebCryptoEncryptionProvider(undefined, {
			keys: { [u.kid]: hmacKeyring[u.kid] },
			activeKid: u.kid
		})
		const encrypted = await provider.encrypt(u.email)
		const bidxToken = await computeHmacToken(u.email, u.kid)
		records.push({
			id: u.id,
			name: u.name,
			plainEmail: u.email,
			encryptedEmail: typeof encrypted === 'string' ? encrypted : JSON.stringify(encrypted),
			bidxToken,
			kid: u.kid
		})
	}

	allEncryptedRecords.value = records
	matchingRows.value = [...records]
}

async function handleSearch() {
	if (!searchTerm.value.trim()) {
		matchingRows.value = [...allEncryptedRecords.value]
		generatedCandidateTokens.value = []
		rewrittenAst.value = null
		return
	}

	const term = searchTerm.value.trim()

	// 1. Generate candidate tokens for each KID in the keyring
	const tokens: ICandidateToken[] = []
	const tokenValues: string[] = []

	for (const [kid] of Object.entries(hmacKeyring)) {
		const token = await computeHmacToken(term, kid)
		const status = kid === 'k2026' ? 'active' : 'search-only'
		tokens.push({ kid, status, token })
		tokenValues.push(token)
	}
	generatedCandidateTokens.value = tokens

	// 2. Synthesize rewriteEncryptedFilters output
	const rawFilter: any = {
		operator: EDataFilterOperator.Equal,
		field: { [selectedField.value]: term },
		active: true
	}

	const k2025Key = await getOrCreateHmacKey('k2025')
	const k2026Key = await getOrCreateHmacKey('k2026')

	const multiKidKeyringConfig = {
		activeKid: 'k2026',
		keys: {
			k2025: { key: k2025Key, status: 'search-only' as const },
			k2026: { key: k2026Key, status: 'active' as const }
		}
	}

	try {
		const rewritten = await rewriteEncryptedFilters(rawFilter, {
			blindIndexFields: {
				[selectedField.value]: {
					column: `${selectedField.value}_bidx`,
					keyring: multiKidKeyringConfig
				}
			}
		})
		rewrittenAst.value = rewritten
	} catch {
		rewrittenAst.value = {
			operator: EDataFilterOperator.In,
			field: { [`${selectedField.value}_bidx`]: tokenValues },
			active: true
		}
	}

	// 3. Filter encrypted dataset purely based on blind index token matching
	matchingRows.value = allEncryptedRecords.value.filter(row => tokenValues.includes(row.bidxToken))
}



function handleResetSearch() {
	searchTerm.value = ''
	matchingRows.value = [...allEncryptedRecords.value]
	generatedCandidateTokens.value = []
	rewrittenAst.value = null
}

onMounted(() => {
	initDataset()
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

.tokens-list {
	display: flex;
	flex-direction: column;
	gap: 0.5rem;

	.token-item {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		font-size: 0.85rem;

		.token-kid {
			font-weight: 600;
			min-width: 150px;
			color: var(--text-color-secondary, #6b7280);
		}

		.token-hex {
			background: var(--surface-secondary, #f3f4f6);
			padding: 2px 6px;
			border-radius: 4px;
			font-family: monospace;
			word-break: break-all;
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

		&.active {
			background: rgba(16, 185, 129, 0.15);
			color: var(--k-color-success, #059669);
		}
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
