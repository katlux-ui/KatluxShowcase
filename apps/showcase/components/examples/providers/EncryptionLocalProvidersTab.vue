<template lang="pug">
ShowcaseViewer
	template(#showcase)
		KGrid(direction="column")
			KPanel
				template(#header) Non-API (Local) Provider Encryption Architecture
				p
					| Both #[NuxtLink(to="/providers/data/flat-client-side") CFlatClientDataProvider] and #[NuxtLink(to="/providers/data/tree-client-side") CTreeClientDataProvider] support native AES-GCM encryption for datasets loaded from non-HTTP sources (such as WebSockets, Web Workers, IndexedDB, or local files).
				ul
					li
						strong Encrypt Eagerly on #[code setData()]: 
						| Ingested rows with plaintext fields listed in #[code fields: [...]] are encrypted immediately upon ingest. #[code allData] always retains ciphertext in memory.
					li
						strong Idempotent Ingestion: 
						| Rows arriving already encrypted (e.g. from an IndexedDB round-trip) are detected via #[code __encrypted: true] and stored as-is without double-encrypting.
					li
						strong Lazy Page Decryption in #[code loadPageData()]: 
						| Only the visible page slice (#[code pageSize] rows) is decrypted into plaintext in #[code pageData].
					li
						strong Non-Blocking Chunked Ingestion (#[code setDataChunked]): 
						| Ingests large datasets in batches, yielding between chunks to keep the browser UI responsive.
					li
						strong Encrypted Field Search (#[code searchIndex: true]): 
						| Enables exact match and substring search on encrypted fields using HMAC-SHA256 blind index tokens and trigram sets via #[code CSearchIndex].

			KPanel
				template(#header) Developer Best Practice
				p(style="color: var(--k-color-warning, #d97706); background: rgba(217, 119, 6, 0.1); padding: 8px 12px; border-radius: 6px; font-size: 0.9rem;")
					b ⚠️ Never implement custom crypto in consumer code: 
					| When loading sensitive PII into client-side data providers, always configure the provider's native #[code encryption] options.

			KPanel
				template(#header) Blind Indexing Trust Model &amp; Security Disclosures
				p
					strong Cryptographic Trust Model:
				p
					| When searching across encrypted records, Katlux supports two architectural trust models:
				ul
					li
						strong End-to-End Zero-Plaintext (Client-Side Indexing): 
						| The client holds the HMAC blind indexing key and computes token hashes locally (using #[code rewriteEncryptedFilters]). The client transmits only opaque HMAC tokens to the server. The server performs database lookups against indexed columns (e.g., #[code email_bidx]) without ever observing plaintext search queries or decrypting records.
					li
						strong Server-Side Blind Indexing (Protected Persistence): 
						| In environments where backend services are trusted with search terms but database storage must remain encrypted at rest, the server derives blind index tokens in memory to query encrypted records. Note: in this model, wire transport carries search terms, so claims of "zero plaintext over HTTP" do not apply.
				p
					strong Security &amp; Information Leakage Disclosures:
				ul
					li
						strong Deterministic Equality Tokens (#[code ==], #[code in]): 
						| Because the HMAC-SHA256 hash is deterministic for a given input, tokens leak the exact frequency distribution of the dataset. For low-entropy fields (such as gender, marital status, boolean flags, or cities), an attacker with database read access can infer plaintexts using frequency analysis and dictionary matching.
					li
						strong Trigram / Substring Tokens: 
						| Substring searching via trigrams leaks approximate string length and character co-occurrence patterns.
					li
						strong Production Best Practice &amp; Low-Cardinality / Enumeration Prohibition: 
						| Only apply blind indexing to genuinely high-entropy, unguessable identifiers (e.g., email addresses, random UUIDs, cryptographic tokens) using a dedicated, cryptographically random 256-bit HMAC key (#[code hmacKey]) completely separated from the data encryption key (DEK). Never pass a human-chosen password as #[code hmacKey]: deterministic string derivation uses a static domain salt (#[code katlux-blind-index-salt-v1]), leaving weak passphrases exposed to offline dictionary attacks if a database dump leaks. #[strong Strictly avoid blind indexing on low-cardinality enumerations, boolean flags, predictable dictionary fields] ($&lt; 1,000$ values), #[strong or structured/bounded identifiers (national IDs, document numbers, SSNs, tax IDs, phone numbers)], whose predictable formats expose deterministic tokens to offline enumeration and demographic correlation attacks. See the #[strong Field Suitability &amp; Threat Model] tab for full matrix guidance.
					li
						strong Raw 32-Byte DEK / ADEK &amp; AES-GCM Rotation Bounds: 
						| Supply a raw 32-byte binary DEK (#[code Uint8Array]/#[code Buffer]) or unwrapped non-extractable #[code CryptoKey] ADEK for row and datatable encryption (reserving PBKDF2 for user-passphrase KEK derivation via #[code CKeyManager.deriveAuthAndEncryptionKeys]) to avoid hitting the batch PBKDF2 salt-derivation DoS cap (#[code DEFAULT_MAX_SALT_DERIVATIONS = 5] in #[code strict: true], #[code 20] in non-strict -> #[code ERR_KDF_SALT_LIMIT_EXCEEDED]) on multi-session pages. Rotate symmetric AES-GCM DEKs via keyrings and #[code reencryptDataset] well before 2#[sup 32] (~4.29 billion) field encryptions per key (NIST SP 800-38D).

	template(#code)
		p.code-note Local provider encryption and chunked ingestion usage:
		CodeBlock
			pre.
				import { CFlatClientDataProvider, CTreeClientDataProvider } from '@katlux/providers'

				// 1. Local Flat Client DataProvider with Field-Level Encryption & Blind Index Search
				const customerProvider = new CFlatClientDataProvider({
				    idKey: 'id',
				    pageSize: 10,
				    encryption: {
				        enabled: true,
				        // In production, resolve a raw 32-byte DEK / unwrapped CryptoKey ADEK and a random 256-bit HMAC key:
				        key: async () => await fetchUnwrappedTenantDek(),
				        hmacKey: async () => await fetchRandom256BitHmacKey(),
				        fields: ['name', 'email', 'ssn'], // ssn stays unindexed randomized AEAD ciphertext
				        blindIndexFields: ['email'],
				        trigramFields: ['name'],
				        searchIndex: true // Enables search/filter on explicitly opted-in encrypted fields
				    }
				})

				// 2. Eager Encryption on Ingest: allData holds ciphertext, pageData is decrypted
				await customerProvider.setData([
				    { id: 1, name: 'Alice Smith', ssn: '123-45-6789', role: 'Admin' },
				    { id: 2, name: 'Bob Jones',   ssn: '987-65-4321', role: 'User'  }
				])

				// 3. Chunked Ingestion for Large Datasets (Non-Blocking UI Thread)
				await customerProvider.setDataChunked(tenThousandRecords, {
				    chunkSize: 1000,
				    onProgress: (p) => console.log(`Encrypted ${p.percent}%`)
				})

				// 4. Exact Match and Substring Search on Encrypted Fields
				customerProvider.setFilter({
				    operator: '==',
				    field: { name: 'Alice Smith' },
				    active: true
				})
				await customerProvider.loadPageData()
</template>

