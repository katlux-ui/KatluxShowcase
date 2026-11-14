<template lang="pug">
h1 Payload Encryption & SSR Security
p.api-description Native, zero-dependency AES-256-GCM in-flight payload encryption and decryption for zero-trust data storage, client-side protection, and SSR memory guards.

p
	NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") 🔒 CWebCryptoEncryptionProvider
	|  · 
	NuxtLink(to="/providers/classes/AEncryptionProvider") 🏛️ AEncryptionProvider
	|  · 
	NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") 📋 IProviderEncryptionOptions
	|  · 
	NuxtLink(to="/providers/interfaces/IEncryptionProvider") 🔌 IEncryptionProvider

KTabs
	KTabItem(title="Interactive Demo" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KGrid(direction="column")
					KPanel
						template(#header) End-to-End Encryption Architecture
						p
							| The Katlux encryption pipeline uses the built-in 
							NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") CWebCryptoEncryptionProvider
							|  (which extends 
							NuxtLink(to="/providers/classes/AEncryptionProvider") AEncryptionProvider
							|  and implements 
							NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptionProvider
							| ) using the standard #[strong Web Crypto API] (#[code crypto.subtle]) to encrypt sensitive payloads on the client before sending them across the network and decrypt incoming ciphertext on the fly.
						p
							b SSR Security Guard (#[code decryptOnSSR: false]): 
							| When disabled during Server-Side Rendering, raw ciphertext is preserved in server memory, logs, and serialized SSR payloads (#[code __NUXT_DATA__]). Decryption is automatically deferred until client-side hydration in the browser.
						p
							b E2EE Threat Model & Multi-User SaaS Scope: 
							| Designed to eliminate risk from catastrophic server-side or database leaks. All GDPR data is stored as ciphertext in the database. Shared access across users in the same tenant is governed by database roles holding encrypted/wrapped keys. Local device protection against trojans/malware is out of scope and remains the endpoint device owner's responsibility.
						p
							b Searchable Encryption & Controlled Leakage: 
							| To filter encrypted fields, use the 
							NuxtLink(to="/providers/encryption/blind-index-search") Multi-KID Blind Index Search
							|  pipeline. In searchable encryption, features (exact blind indexing, trigrams, range buckets) are opt-in toggles with documented cryptographic leakage trade-offs. Client providers never keep bulk decrypted data in RAM—only the visible page slice is decrypted on the fly.
						p
							| Configured via #[NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") IProviderEncryptionOptions] on data providers (such as #[NuxtLink(to="/providers/classes/ADataProvider") ADataProvider] implementations) or directly on #[NuxtLink(to="/providers/request/request-provider") RequestProvider] and #[NuxtLink(to="/providers/interfaces/IRequestOptions") IRequestOptions].

					KPanel
						template(#header) Live Cryptographic Sandbox
						p.security-warning-sandbox(style="color: var(--k-color-warning, #d97706); background: rgba(217, 119, 6, 0.1); padding: 8px 12px; border-radius: 6px; margin-bottom: 12px; font-size: 0.9rem;")
							b ⚠️ Production Security Notice: 
							| Never hardcode master secrets or passphrases in production frontend source code. In production applications, obtain keys dynamically from an authenticated session or secure key agreement.
						KGrid(direction="column")
							KGrid(:columns="2")
								KTextbox(v-model="secretKey" label="Secret Key / Passphrase")
								KTextbox(v-model="sampleData.customer" label="Customer Name")
							KGrid(:columns="2")
								KTextbox(v-model="sampleData.balance" label="Account Balance")
								KTextbox(v-model="sampleData.accountNumber" label="Account Number")

							KGrid(align="center")
								KButton(@click="handleEncrypt" type="primary") Encrypt Payload
								KButton(@click="handleDecrypt" type="default" :disabled="!encryptedEnvelope") Decrypt Payload
								KButton(@click="regenerateKey" type="default") 🔄 Regenerate Ephemeral Key

							KPanel(v-if="encryptedEnvelope")
								template(#header) Encrypted Envelope (Wire Transmission)
								pre.envelope-display {{ JSON.stringify(encryptedEnvelope, null, 2) }}

							KPanel(v-if="decryptedResult")
								template(#header) Decrypted Result (Client Memory)
								pre.envelope-display {{ JSON.stringify(decryptedResult, null, 2) }}

			template(#code)
				p.code-note
					| Standard payload encryption uses 
					NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") CWebCryptoEncryptionProvider
					|  (AES-256-GCM cipher provider extending 
					NuxtLink(to="/providers/classes/AEncryptionProvider") AEncryptionProvider
					| ). Configured via 
					NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") IProviderEncryptionOptions
					| :
				CodeBlock
					pre.
						import { CAPIFlatClientDataProvider, RequestProvider, CWebCryptoEncryptionProvider } from '@katlux/providers'

						// 1. Data Provider with End-to-End Encryption & SSR Memory Guard
						const customerProvider = new CAPIFlatClientDataProvider({
						    idKey: 'id',
						    apiUrl: '/api/customers',
						    encryption: {
						        enabled: true,
						        key: () => useAuth().getSessionSecret(), // Dynamic async key
						        decryptOnSSR: false                      // Prevents plaintext in server memory
						    }
						})

						// 2. Direct RequestProvider Outbound/Inbound Encryption using CWebCryptoEncryptionProvider
						const requestProvider = new RequestProvider()
						requestProvider.setEncryption({
						    enabled: true,
						    key: () => useAuth().getSessionSecret(), // Obtain dynamically from authenticated session
						    // Custom cipher instance implementing IEncryptionProvider:
						    // customProvider: new CWebCryptoEncryptionProvider('passphrase')
						})

						// Outbound mutations (POST/PUT/PATCH) are automatically encrypted
						await requestProvider.request('/api/customers', {
						    method: 'POST',
						    body: { name: 'Alice Smith', balance: 50000 }
						})

	KTabItem(title="Multi-User Envelope Encryption")
		ShowcaseViewer
			template(#showcase)
				KGrid(direction="column")
					KPanel
						template(#header) Hierarchical Key Architecture (Multi-User Multi-Tenant)
						p
							| In multi-user enterprise systems (such as GDPR-compliant SaaS platforms), data cannot be tied to a single user's credentials. 
							| Katlux implements #[strong Envelope Encryption] with a two-tier key hierarchy:
						ul
							li
								strong Account Data Encryption Key (ADEK): 
								| A high-entropy 256-bit symmetric AES key generated per Account/Tenant. Table rows and fields are encrypted with the ADEK. The ADEK is never stored in plaintext in the database.
							li
								strong User Key Encryption Keys (KEK): 
								| Each authorized user possesses an asymmetric key pair (RSA-OAEP or ECDH). The Account ADEK is wrapped (encrypted) individually for each authorized user.
							li
								strong Cross-User Collaboration: 
								| User A inserts medical/financial records encrypted with the ADEK. User B unwraps the ADEK using their own private key, enabling instant viewing and editing under the same Account. Unauthorized users cannot unwrap the ADEK or read the data.

					KPanel
						template(#header) Live Multi-User Lifecycle Simulation
						KGrid(direction="column")
							KGrid(align="center")
								KButton(@click="runMultiUserSimulation" type="primary" :disabled="simulating") Run Multi-User Lifecycle Demo

							KPanel(v-if="simLog.length > 0")
								template(#header) Execution Trace
								pre.envelope-display {{ simLog.join('\n') }}

							KGrid(:columns="2" v-if="simInsertedRecord")
								KPanel
									template(#header) Database State (Wire / Storage)
									pre.envelope-display {{ JSON.stringify(simInsertedRecord, null, 2) }}
								KPanel
									template(#header) User B's Decrypted View
									pre.envelope-display {{ JSON.stringify(simDecryptedRecord, null, 2) }}

			template(#code)
				p.code-note
					| Multi-user envelope encryption workflow using 
					NuxtLink(to="/providers/classes/CKeyManager") CKeyManager
					|  and 
					NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") CWebCryptoEncryptionProvider
					| :
				CodeBlock
					pre.
						import { CKeyManager, CWebCryptoEncryptionProvider } from '@katlux/providers'

						// 1. Account Creation: Generate high-entropy Account Data Encryption Key (ADEK)
						const adek = await CKeyManager.generateAccountDataKey()

						// 2. Wrap ADEK for each authorized user's public key
						const userAPair = await CKeyManager.generateRSAKeyPair(2048)
						const userBPair = await CKeyManager.generateRSAKeyPair(2048)

						const wrappedForUserA = await CKeyManager.wrapAccountKeyForUser(adek, userAPair.publicKey)
						const wrappedForUserB = await CKeyManager.wrapAccountKeyForUser(adek, userBPair.publicKey)

						// 3. User A inserts customer record encrypted with ADEK (pure whitelist fields)
						const providerA = new CWebCryptoEncryptionProvider(adek)
						const encryptedRecord = await providerA.encrypt(
						    { id: 101, name: 'Alice Enterprise', ssn: '999-00-1234', revenue: 5000000 },
						    { fields: ['ssn', 'revenue'] }
						)

						// 4. User B logs in, unwraps ADEK using their own private key
						const userB_ADEK = await CKeyManager.unwrapAccountKeyForUser(wrappedForUserB, userBPair.privateKey)
						const providerB = new CWebCryptoEncryptionProvider(userB_ADEK)

						// 5. User B decrypts record seamlessly
						const decryptedRecord = await providerB.decrypt(encryptedRecord, { fields: ['ssn', 'revenue'] })
						// Result: ssn and revenue restored with 100% fidelity; id remains queryable plaintext

	KTabItem(title="Local Providers (Non-API)")
		ShowcaseViewer
			template(#showcase)
				KGrid(direction="column")
					KPanel
						template(#header) Non-API (Local) Provider Encryption Architecture (DEBT-005)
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
								strong Production Best Practice &amp; Low-Cardinality Prohibition: 
								| Only apply blind indexing to high-entropy, unique or semi-unique identifiers (e.g., email addresses, tax IDs, SSNs, phone numbers, account numbers) using a dedicated HMAC key (#[code hmacKey]) completely separated from the data encryption key (DEK). #[strong Strictly avoid blind indexing on low-cardinality enumerations, boolean flags, or predictable dictionary fields] ($< 1,000$ values), which can be trivially cracked by comparing token frequencies to public population baselines. See the #[strong Field Suitability &amp; Threat Model] tab for full matrix guidance.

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
						        // In production, resolve tenant key from authenticated session callback or KMS:
						        key: async () => await fetchSessionTenantKey(),
						        fields: ['name', 'ssn'],
						        searchIndex: true // Enables search/filter on encrypted fields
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

	KTabItem(title="Field Suitability & Threat Model")
		KGrid(direction="column" gap="1.5rem")
			KPanel
				template(#header) Field Suitability Matrix ("Hangi Alanlar İçin?")
				p
					| Choosing the right encryption strategy requires balancing #[strong query utility] against #[strong information leakage].
					| Storing data with deterministic blind indexing or trigrams improves searchable convenience but leaks frequency distributions.
				p
					| Review this matrix before defining encrypted columns or creating search indices:

				.matrix-table-wrapper(style="overflow-x: auto;")
					table.api-table
						thead
							tr
								th Strategy
								th Suitable Fields &amp; Data
								th Required Entropy
								th Query Capabilities
								th Information Leakage / Tradeoffs
								th Architecture Recommendation
						tbody
							tr
								td
									strong Plaintext / Unencrypted
								td Public IDs, system timestamps, foreign keys, non-sensitive categories (#[code id], #[code created_at], #[code status], #[code role])
								td Public / Any
								td Full SQL &amp; AST expressions (#[code =], #[code !=], #[code <], #[code >], #[code LIKE], #[code IN], Sorting, Grouping)
								td Zero confidentiality. Stored in cleartext, visible to database admins, dumps, and query logs.
								td #[strong Operational metadata &amp; relations]. Do not encrypt fields needed for heavy relational joins or non-sensitive filters.
							tr
								td
									strong Standard AES-256-GCM Envelope Encryption
								td Highly sensitive PII, passwords, private keys, medical notes, credit card CVVs, rich text payloads (#[code medical_notes], #[code api_secret], #[code cvv])
								td High or Low
								td None (direct ciphertext storage only; decrypted in client memory or authorized application layer)
								td Zero index leakage. Randomized IV/nonce ensures identical plaintexts yield completely different ciphertexts. Immune to frequency analysis.
								td #[strong Gold standard for confidential data]. Use whenever fields do not require server-side filtering, searching, or indexing.
							tr
								td
									strong Blind Index Equality Token (HMAC-SHA256)
								td High-entropy unique / semi-unique identifiers: #[code email], #[code ssn], #[code tax_id], #[code phone_number], #[code national_id], #[code uuid]
								td
									strong(style="color: var(--k-color-warning, #d97706);") High Entropy Only
								td Exact match (#[code ==], #[code !=], #[code IN], #[code NOT IN]) via B-Tree index on #[code *_bidx]
								td Deterministic token preserves equality and frequency distributions. Duplicates and recurring values are observable.
								td #[strong Use strictly for high-entropy unique identifiers]. Always isolate the HMAC key from the DEK. Never apply to low-cardinality fields.
							tr
								td
									strong Trigram Substring Search
								td Long, high-entropy textual strings requiring substring queries: #[code full_name], #[code address_line], #[code company_name]
								td High to Medium
								td Substring / Contains search via GIN inverted index (#[code @>] array containment) on #[code *_trigrams]
								td Leaks approximate string length and character co-occurrence patterns.
								td #[strong Use with caution on high-entropy text]. Enforce 3+ character minimum query length in client UI. Do not apply to small discrete enum sets.
							tr
								td
									strong Shadow Bucketing / Range Tokens (RFC-001 / TASK-031)
								td Numeric ranges, dates, monetary amounts, age groups, salaries (#[code salary_bucket], #[code created_date_bucket], #[code credit_score_range])
								td Low to Medium
								td Range queries (#[code >], #[code <], #[code >=], #[code <=], #[code BETWEEN]) on discretized bucket values
								td Coarse range leakage. Reveals which discrete bucket a record falls into.
								td #[strong Recommended when range search is strictly necessary]. Tune bucket granularity to balance query precision against distribution leakage.

			KPanel
				template(#header) Threat Model: Low-Cardinality &amp; Frequency Analysis Attacks
				p.security-warning-sandbox(style="color: var(--k-color-error, #ef4444); background: rgba(239, 68, 68, 0.1); padding: 10px 14px; border-radius: 6px; margin-bottom: 12px; font-size: 0.92rem;")
					strong 🚨 Critical Vulnerability Warning: Never Blind-Index Low-Cardinality Fields
				p
					| Blind indexing uses a keyed cryptographic hash (HMAC-SHA256) without random IVs to ensure that identical plaintexts generate identical hash digests.
					| While computationally infeasible to reverse via brute-force, deterministic tokens #[strong preserve the exact frequency distribution of the underlying data].
				ul
					li
						strong How the Frequency Attack Works: 
						| If a low-cardinality field like #[code gender] ([M, F, O]), boolean flags (#[code true/false]), or #[code marital_status] is blind-indexed, an attacker with read access to the encrypted table needs #[strong zero cryptographic keys] to recover the data.
					li
						strong Demographic Statistical Correlation: 
						| In a database of 100,000 users, the gender distribution closely reflects known national statistics (~50.5% female, 49.5% male). The attacker simply counts the token hashes: the hash appearing 50,500 times is Female, and the hash appearing 49,500 times is Male. The entire column is 100% de-anonymized.
					li
						strong The Cardinality Rule: 
						| If a column has fewer than #[strong 1,000 distinct possibilities] in the domain, or values consist of predictable dictionary terms, #[strong do NOT create a blind index].
					li
						strong Safer Alternatives: 
						| Leave low-sensitivity categories in plaintext, or use standard envelope encryption (AES-256-GCM) combined with in-memory client filtering (#[code decryptedCache: true]).

	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) IProviderEncryptionOptions
				p.api-description
					| Configuration parameters supported by 
					NuxtLink(to="/providers/request/request-provider") RequestProvider
					| , 
					NuxtLink(to="/providers/data/flat-api-client-side") CAPIFlatClientDataProvider
					| , and 
					NuxtLink(to="/providers/data/tree-api-client-side") CAPITreeClientDataProvider
					| .
					br
					NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") View dedicated IProviderEncryptionOptions reference page →
				table.api-table
					thead
						tr
							th Option
							th Type
							th Default
							th Description
					tbody
						tr
							td enabled
							td boolean
							td false
							td Toggles payload encryption on or off.
						tr
							td key
							td string | CryptoKey | (() => Promise&lt;string | CryptoKey&gt;)
							td undefined
							td Secret key string, native CryptoKey instance, or async callback returning the decryption key.
						tr
							td decryptOnSSR
							td boolean
							td false
							td
								| When false, server never decrypts ciphertext into Node.js memory or SSR transfer payloads. Decryption executes during client-side hydration.
						tr
							td fields
							td string[]
							td undefined
							td Optional list of field names. When specified, only these properties are encrypted/decrypted, leaving metadata in plaintext.
						tr
							td decryptedCache
							td boolean
							td false
							td
								| Enables an in-memory decrypted row cache on client-side data providers (#[code CFlatClientDataProvider], #[code CTreeClientDataProvider]) to evaluate local filters without a blind index.
						tr
							td searchIndex
							td boolean
							td false
							td Enables HMAC-SHA256 blind indexing and trigram substring search over encrypted fields via #[code CSearchIndex], keeping dataset encrypted at rest.
						tr
							td algorithm
							td 'AES-GCM' | string
							td 'AES-GCM'
							td Cryptographic cipher algorithm identifier.
						tr
							td customProvider
							td
								NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptionProvider
							td undefined
							td
								| Pluggable custom cipher adapter implementing #[NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptionProvider] or extending #[NuxtLink(to="/providers/classes/AEncryptionProvider") AEncryptionProvider].

			KPanel
				template(#header) Encrypted Envelope Format
				p.api-description Standard JSON envelope structure exchanged across APIs:
				pre.code-preview.
					interface IEncryptedPayload {
					    __encrypted: true
					    ciphertext: string // Base64 ciphertext
					    iv: string         // Base64 96-bit initialization vector
					    alg: 'AES-GCM'
					}

			KPanel
				template(#header) Algorithm Selection Guide
				table.api-table
					thead
						tr
							th Scenario
							th Recommended Provider
							th Strategy &amp; Security Notes
					tbody
						tr
							td General client-side &amp; GDPR PII protection
							td
								NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") CWebCryptoEncryptionProvider
							td AES-GCM-256 (Hardware-accelerated native AEAD)
						tr
							td Human-typed passphrases
							td
								NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") CWebCryptoEncryptionProvider
							td AES-GCM-256 + #[code kdf: 'pbkdf2'] (310,000 rounds against brute-force)
						tr
							td Machine / Database UUID keys
							td
								NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") CWebCryptoEncryptionProvider
							td AES-GCM-256 + #[code kdf: 'hkdf'] (High-throughput key expansion)
						tr
							td Multi-user role sharing (Account Key wrapping)
							td
								NuxtLink(to="/providers/classes/CECDHEncryptionProvider") CECDHEncryptionProvider
							td ECDH P-256 + HKDF + AES-GCM (Sender-ephemeral Account Key wrapping)
						tr
							td Asymmetric single-recipient encryption
							td
								NuxtLink(to="/providers/classes/CRSAEncryptionProvider") CRSAEncryptionProvider
							td RSA-OAEP-4096 + AES-GCM hybrid scheme
						tr
							td Node.js server routes &amp; sync tasks
							td
								NuxtLink(to="/providers/classes/CNodeCryptoEncryptionProvider") CNodeCryptoEncryptionProvider
							td Synchronous AES-GCM (100% interoperable with WebCrypto)
						tr
							td Legacy systems requiring CBC mode
							td
								NuxtLink(to="/providers/classes/CWebCryptoAESCBCProvider") CWebCryptoAESCBCProvider
							td AES-CBC-256 + HMAC-SHA-256 (Encrypt-then-MAC)

			KPanel
				template(#header) Key Lifecycle Toolbox
				p
					| Use #[NuxtLink(to="/providers/classes/CKeyManager") CKeyManager] for key generation, JWK import/export, key wrapping (AES-KW / RSA-OAEP), and standard Key Derivation Functions (PBKDF2 / HKDF).

			KPanel
				template(#header) Related Classes, Interfaces &amp; Links
				table.api-table
					thead
						tr
							th Symbol
							th Category
							th Description
					tbody
						tr
							td
								NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") CWebCryptoEncryptionProvider
							td Class
							td Native hardware-accelerated AES-256-GCM cipher provider.
						tr
							td
								NuxtLink(to="/providers/classes/CWebCryptoAESCBCProvider") CWebCryptoAESCBCProvider
							td Class
							td Authenticated AES-CBC-256 + HMAC-SHA-256 cipher provider.
						tr
							td
								NuxtLink(to="/providers/classes/CRSAEncryptionProvider") CRSAEncryptionProvider
							td Class
							td Asymmetric RSA-OAEP-4096 + AES-GCM hybrid cipher provider.
						tr
							td
								NuxtLink(to="/providers/classes/CECDHEncryptionProvider") CECDHEncryptionProvider
							td Class
							td Elliptic Curve Diffie-Hellman (ECDH) forward-secure cipher provider.
						tr
							td
								NuxtLink(to="/providers/classes/CNodeCryptoEncryptionProvider") CNodeCryptoEncryptionProvider
							td Class
							td Server-side synchronous AES-GCM-256 cipher provider for Node.js.
						tr
							td
								NuxtLink(to="/providers/classes/CKeyManager") CKeyManager
							td Utility
							td Static key lifecycle management, wrapping, and KDF derivation.
						tr
							td
								NuxtLink(to="/providers/classes/AEncryptionProvider") AEncryptionProvider
							td Abstract Class
							td Foundational base class managing key state for custom encryption providers.
						tr
							td
								NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") IProviderEncryptionOptions
							td Interface
							td Full configuration schema reference for data and request provider encryption.
						tr
							td
								NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptionProvider
							td Interface
							td Pluggable cipher adapter interface for custom encryption algorithms.
						tr
							td
								NuxtLink(to="/providers/interfaces/IKeyPair") IKeyPair
							td Interface
							td Key pair container for asymmetric / hybrid providers.
						tr
							td
								NuxtLink(to="/providers/interfaces/IKDFOptions") IKDFOptions
							td Interface
							td Configuration options for PBKDF2 and HKDF derivation.
						tr
							td
								NuxtLink(to="/providers/request/request-provider") RequestProvider
							td Class
							td Core HTTP client engine supporting transparent payload encryption.
						tr
							td
								NuxtLink(to="/providers/interfaces/IRequestOptions") IRequestOptions
							td Interface
							td Request options reference including per-call encryption overrides.
</template>

<script lang="ts" setup>
	import { ref, reactive, onMounted } from 'vue'
	import { CKeyManager, CWebCryptoEncryptionProvider, type IEncryptedPayload } from '@katlux/providers'
	import { useDemoCrypto } from '~/composables/useDemoCrypto'

	const { createEphemeralKey } = useDemoCrypto()

	// Initialize deterministically for SSR/hydration; generate ephemeral key strictly on client mount.
	const secretKey = ref('')

	onMounted(() => {
		if (!secretKey.value) {
			secretKey.value = createEphemeralKey()
		}
	})

	const regenerateKey = () => {
		secretKey.value = createEphemeralKey()
		encryptedEnvelope.value = null
		decryptedResult.value = null
	}
	const sampleData = reactive({
		customer: 'Global Logistics Corp',
		balance: '$2,450,000.00',
		accountNumber: 'ACC-98234-X'
	})

	const encryptedEnvelope = ref<IEncryptedPayload | null>(null)
	const decryptedResult = ref<unknown>(null)

	const handleEncrypt = async () => {
		if (!secretKey.value) {
			secretKey.value = createEphemeralKey()
		}
		const cipher = new CWebCryptoEncryptionProvider(secretKey.value)
		encryptedEnvelope.value = await cipher.encrypt({ ...sampleData })
		decryptedResult.value = null
	}

	const handleDecrypt = async () => {
		if (!encryptedEnvelope.value) return
		const cipher = new CWebCryptoEncryptionProvider(secretKey.value)
		decryptedResult.value = await cipher.decrypt(encryptedEnvelope.value)
	}

	// Multi-User Envelope Simulation State
	const simulating = ref(false)
	const simLog = ref<string[]>([])
	const simInsertedRecord = ref<Record<string, unknown> | null>(null)
	const simDecryptedRecord = ref<Record<string, unknown> | null>(null)

	const runMultiUserSimulation = async () => {
		simulating.value = true
		simLog.value = []
		simInsertedRecord.value = null
		simDecryptedRecord.value = null

		try {
			simLog.value.push('1. [Account Admin] Generating 256-bit AES-GCM Account Data Encryption Key (ADEK)...')
			const adek = await CKeyManager.generateAccountDataKey()

			simLog.value.push('2. [Identity Service] Generating RSA-2048 Key Pairs for User A (Alice, Admin) and User B (Bob, Member)...')
			const userAPair = await CKeyManager.generateRSAKeyPair(2048)
			const userBPair = await CKeyManager.generateRSAKeyPair(2048)
			const userCPair = await CKeyManager.generateRSAKeyPair(2048) // Unauthorized

			simLog.value.push('3. [Key Management] Wrapping Account ADEK with User A and User B public keys...')
			const wrappedA = await CKeyManager.wrapAccountKeyForUser(adek, userAPair.publicKey)
			const wrappedB = await CKeyManager.wrapAccountKeyForUser(adek, userBPair.publicKey)
			simLog.value.push(`   - Wrapped for User A: ${wrappedA.slice(0, 28)}...`)
			simLog.value.push(`   - Wrapped for User B: ${wrappedB.slice(0, 28)}...`)

			simLog.value.push('4. [User A Session] Alice inserts patient medical record with encrypted fields ["diagnosis", "treatment"]...')
			const aliceCipher = new CWebCryptoEncryptionProvider(adek)
			const record = {
				id: 'REC-901',
				patientName: 'Jane Doe',
				diagnosis: 'Type 2 Diabetes Mellitus',
				treatment: 'Metformin 500mg BID',
				hospital: 'St. Jude Medical Center'
			}
			const encrypted = await aliceCipher.encrypt(record, { fields: ['diagnosis', 'treatment'] })
			simInsertedRecord.value = encrypted
			simLog.value.push('   - Record encrypted. In database: diagnosis & treatment are ciphertext envelopes; id, patientName, hospital remain queryable plaintext.')

			simLog.value.push('5. [User B Session] Bob logs in, unwraps Account ADEK with his private key...')
			const bobADEK = await CKeyManager.unwrapAccountKeyForUser(wrappedB, userBPair.privateKey)
			const bobCipher = new CWebCryptoEncryptionProvider(bobADEK)
			const decrypted = await bobCipher.decrypt(encrypted, { fields: ['diagnosis', 'treatment'] })
			simDecryptedRecord.value = decrypted
			simLog.value.push('   - Bob successfully decrypted the record!')

			simLog.value.push('6. [Unauthorized Check] User C (Charlie) attempts to unwrap User B\'s wrapped ADEK with Charlie\'s private key...')
			try {
				await CKeyManager.unwrapAccountKeyForUser(wrappedB, userCPair.privateKey)
				simLog.value.push('   - CRITICAL ERROR: Charlie unwrapped the key!')
			} catch (err: unknown) {
				simLog.value.push(`   - [ACCESS DENIED] Decryption rejected: ${(err as Error).message}`)
			}
			simLog.value.push('✔ Multi-user envelope encryption lifecycle completed successfully!')
		} catch (err: unknown) {
			simLog.value.push(`Error: ${(err as Error).message}`)
		} finally {
			simulating.value = false
		}
	}

	definePageMeta({})
</script>

<style lang="sass">
.envelope-display
	background: var(--bg-surface-secondary, rgba(0, 0, 0, 0.05))
	border: 1px solid var(--border-color, rgba(255, 255, 255, 0.1))
	border-radius: var(--border-radius-m, 6px)
	padding: 12px
	font-family: monospace
	font-size: 0.85rem
	overflow-x: auto
	max-height: 200px
</style>
