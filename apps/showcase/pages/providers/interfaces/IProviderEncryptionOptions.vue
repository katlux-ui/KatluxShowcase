<template lang="pug">
h1 IProviderEncryptionOptions Interface
p.api-description Configuration object for the Katlux end-to-end encryption pipeline. Accepted by #[code RequestProvider.setEncryption()], and the #[code encryption] option on #[code AAPIDataProvider]-based providers (#[code CAPIFlatClientDataProvider], #[code CAPITreeClientDataProvider]). Uses the standard #[strong Web Crypto API] (#[code crypto.subtle]) with AES-256-GCM by default — zero external npm dependencies.

p
	NuxtLink(to="/providers/request/encryption") 📖 Encryption &amp; SSR Security Guide
	|  · 
	NuxtLink(to="/providers/classes/EncryptionProviderFactory") 🏭 EncryptionProviderFactory
	|  · 
	NuxtLink(to="/providers/types/EEncryptionAlgorithm") 🏷️ EEncryptionAlgorithm
	|  · 
	NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") 🔒 CWebCryptoEncryptionProvider
	|  · 
	NuxtLink(to="/providers/classes/AEncryptionProvider") 🏛️ AEncryptionProvider
	|  · 
	NuxtLink(to="/providers/interfaces/IEncryptionProvider") 🔌 IEncryptionProvider
	|  · 
	NuxtLink(to="/providers/encryption/wire-format") 🌐 Wire Format &amp; Interop Spec

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Usage Examples
					KGrid(direction="column")
						p.security-warning-box(style="color: var(--k-color-warning, #d97706); background: rgba(217, 119, 6, 0.1); padding: 8px 12px; border-radius: 6px; font-size: 0.9rem;")
							b ⚠️ Security Notice: 
							| Never store symmetric secrets in public client configs (such as #[code useRuntimeConfig().public]). Keys must be retrieved dynamically per session via authenticated APIs. Offline mutation queues automatically persist payloads in encrypted form.
						p
							| Use #[code IProviderEncryptionOptions] to configure encryption on a data provider (e.g. 
							NuxtLink(to="/providers/classes/ADataProvider") ADataProvider
							|  implementations) or directly on 
							NuxtLink(to="/providers/request/request-provider") RequestProvider
							| :
						KGrid(:columns="2")
							KPanel
								template(#header) 1 · Server-side raw 32-byte DEK (Buffer / Uint8Array)
								pre.code-preview.
									// Server-side only (never use runtimeConfig.public for secrets!)
									// Decode a raw 32-byte binary DEK so row encryption bypasses PBKDF2 salt budgets:
									const provider = new CAPIFlatClientDataProvider({
									  encryption: {
									    enabled: true,
									    key: () => Buffer.from(useRuntimeConfig().dataEncryptionKeyBase64, 'base64'),
									    kid: 'tenant-v1'
									  }
									})
							KPanel
								template(#header) 2 · SSR Security Guard
								pre.code-preview.
									const provider = new CAPIFlatClientDataProvider({
									  encryption: {
									    enabled: true,
									    key: () => getSessionMasterKey(),
									    decryptOnSSR: false
									  }
									})
						KGrid(:columns="2")
							KPanel
								template(#header) 3 · Async key provider (unwrapped CryptoKey ADEK / KMS)
								pre.code-preview.
									// Recommended for browser & datatable rows: return an unwrapped non-extractable CryptoKey ADEK
									// or raw 32-byte Uint8Array DEK (reserve PBKDF2 for user-passphrase KEK derivation).
									const provider = new CAPIFlatClientDataProvider({
									  encryption: {
									    enabled: true,
									    key: () => useAuth().getUnwrappedAccountDataKey()
									  }
									})
							KPanel
								template(#header) 4 · Field-level encryption
								pre.code-preview.
									const provider = new CAPIFlatClientDataProvider({
									  encryption: {
									    enabled: true,
									    key: () => useAuth().getUnwrappedAccountDataKey(),
									    fields: ['ssn', 'balance', 'fullName']
									  }
									})
						KGrid(:columns="2")
							KPanel
								template(#header) 5 · Multi-Key Rotation Keyring
								pre.code-preview.
									const provider = new CAPIFlatClientDataProvider({
									  encryption: {
									    enabled: true,
									    keys: { 'k2025': oldKey, 'k2026': newKey },
									    activeKid: 'k2026',
									    fields: ['ssn']
									  }
									})
							KPanel
								template(#header) 6 · Strict Decryption &amp; AAD Context Binding
								pre.code-preview.
									const provider = new CAPIFlatClientDataProvider({
									  encryption: {
									    enabled: true,
									    key: () => useAuth().getSessionKey(),
									    fields: ['email'],
									    aadFields: ['contact_id', 'version'],
									    strict: true,
									    onDecryptError: true
									  }
									})
						KGrid(:columns="2")
							KPanel
								template(#header) 7 · Local Filter Decrypted Cache
								pre.code-preview.
									const provider = new CFlatClientDataProvider({
									  encryption: {
									    enabled: true,
									    key: () => useAuth().getSessionKey(),
									    fields: ['secretNote', 'ssn'],
									    decryptedCache: true // Evaluates filters locally without blind index
									  }
									})
							KPanel
								template(#header) 8 · Selective Blind Index &amp; Trigram Search (CSearchIndex)
								pre.code-preview.
									const provider = new CFlatClientDataProvider({
									  encryption: {
									    enabled: true,
									    key: () => useAuth().getSessionKey(),
									    hmacKey: () => useAuth().getHmacIndexKey(),
									    fields: ['email', 'fullName', 'ssn'], // ssn stays pure randomized AEAD ciphertext
									    blindIndexFields: ['email'], // exact-match (_bidx) opt-in only
									    trigramFields: ['fullName'] // substring (_trigrams) opt-in only
									  }
									})
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import { CAPIFlatClientDataProvider, RequestProvider, CWebCryptoEncryptionProvider } from '@katlux/providers'
						import type { IProviderEncryptionOptions } from '@katlux/providers'

						// ── Option A: Configure on DataProvider ───────────────────────────────
						const customerProvider = new CAPIFlatClientDataProvider({
						    idKey: 'id',
						    apiUrl: '/api/customers',
						    encryption: {
						        enabled: true,
						        key: () => useAuth().getSessionSecret(), // Session-derived key callback
						        decryptOnSSR: false,
						        fields: ['email', 'phone', 'address']
						    }
						})

						// ── Option B: Configure directly on RequestProvider ────────────────────
						const rp = new RequestProvider()
						rp.setEncryption({
						    enabled: true,
						    key: () => useAuth().getSessionSecret()
						})

						await rp.request('/api/contacts', {
						    method: 'POST',
						    body: { name: 'Alice', ssn: '123-45-6789' }
						})

	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) IProviderEncryptionOptions Properties
				p.api-description All properties are optional. At minimum, set #[code enabled: true] and #[code key] to activate encryption.
				table.api-table
					thead
						tr
							th Property
							th Type
							th Default
							th Description
					tbody
						tr
							td enabled
							td boolean
							td false
							td Master toggle. When #[code false], the pipeline is bypassed entirely and all requests proceed as plain HTTP.
						tr
							td key
							td string | CryptoKey | (() => Promise&lt;string | CryptoKey&gt;)
							td undefined
							td Secret key, passphrase string, native #[code CryptoKey], or an async callback function returning any of the above. The callback is resolved fresh on every encrypt/decrypt call, enabling session-scoped or KMS-sourced keys.
						tr
							td keys
							td Record&lt;string, TKeyProvider | IKeyPair&gt;
							td undefined
							td
								| Built-in Keyring dictionary mapping key identifiers (kid) to raw 32-byte DEKs (#[code Uint8Array]/#[code Buffer]), unwrapped #[code CryptoKey] ADEKs, or keypairs. Enables zero-downtime key rotation across historical and active keys.
								br
								strong 🔄 AES-GCM Rotation Bound (NIST SP 800-38D): 
								| Rotate symmetric AES-GCM DEKs via keyrings (#[code keys] / #[code activeKid]) and #[code reencryptDataset] well before 2#[sup 32] (~4.29 billion) random-IV field encryptions per key.
						tr
							td activeKid
							td string
							td undefined
							td Active key identifier from #[code keys] used for outbound encryption. All new envelopes are stamped with this kid.
						tr
							td allowedKids
							td string[]
							td undefined
							td Whitelist of permitted Key Identifiers. Envelopes carrying unauthorized or unrecognized kids are rejected. Defaults to #[code Object.keys(keys)].
						tr
							td allowedAlgorithms
							td string[]
							td undefined
							td Whitelist of permitted decryption algorithms (e.g. #[code ['AES-GCM']]). Protects against cipher downgrade attacks.
						tr
							td strict
							td boolean
							td false
							td When #[code true], enables strict decryption enforcement: unencrypted plain values in configured #[code fields] throw an injection violation instead of passing through, and #[code allowedAlgorithms] defaults to #[code ['AES-GCM']].
						tr
							td aadFields
							td string[]
							td undefined
							td
								| Sibling record fields (e.g. #[code ['tenant_id', 'contact_id', 'version']]) deterministically bound into AES-GCM Authenticated Additional Data (#[code canonical-field-v1]) to prevent cross-row and cross-parent transposition tampering.
								br
								strong ⚠️ Database Auto-Increment Primary-Key Pitfall: 
								| Field-level AAD binds #[code |record:&lt;id&gt;] when an #[code id]/#[code _id]/#[code uuid]/#[code key] exists. Encrypting a record on the client #[strong before] a database assigns an auto-increment integer #[code id] seals #[code aad:|field:email], whereas reading it back with #[code id: 42] verifies #[code aad:|record:42|field:email] and fails GCM authentication. Always generate an immutable client-side ID (e.g. UUIDv4/v7) prior to field encryption (see #[NuxtLink(to="/providers/encryption/wire-format") Wire Format &amp; Interop Spec]).
						tr
							td baseAad
							td string
							td undefined
							td Base domain prefix prepended to Authenticated Additional Data context strings.
						tr
							td bindRequestContextAad
							td boolean
							td false
							td
								| When #[code true], binds HTTP method and canonical normalized URL (#[code req:&lt;METHOD&gt;:&lt;normalizedUrl&gt;]) into AEAD AAD on outer transport envelopes to prevent cross-endpoint replay.
								br
								| Decoupled from persisted field-level envelopes so records written via #[code POST]/#[code PUT] decrypt cleanly on #[code GET].
						tr
							td aadStripQueryParams
							td string[]
							td undefined
							td
								| Optional case-insensitive list of query parameter names (supports trailing #[code *] prefixes such as #[code 'utm_*']) to strip during request-context AAD URL normalization.
								br
								| By default, all query parameters (including #[code cb], #[code timestamp], #[code _], and #[code _t]) are preserved.
						tr
							td onDecryptError
							td ((info: IDecryptErrorInfo) =&gt; unknown) | boolean | string
							td undefined
							td Per-field decryption error handler. Can be a custom callback returning fallback data, a safe placeholder string, or #[code true] to yield #[code '[⚠ Decryption Error]']. Prevents single corrupted fields from crashing entire table views.
						tr
							td decryptOnSSR
							td boolean
							td false
							td
								| When #[code false], the server-side rendering context will #[strong not] decrypt inbound ciphertext into Node.js memory or SSR transfer payloads (#[code __NUXT_DATA__]).
								br
								| Decryption is automatically deferred to client-side hydration — GDPR-sensitive plaintext never touches the server application layer.
						tr
							td fields
							td string[]
							td undefined
							td Optional array of field names for #[strong field-level encryption]. Only the listed properties on each record are encrypted/decrypted. All other fields (e.g. #[code id], #[code status]) remain in plaintext, preserving server-side indexing while protecting PII.
						tr
							td decryptedCache
							td boolean
							td false
							td
								| Controls in-memory decrypted row retention across both client-side data providers (#[code AEncryptedClientProvider], #[code CFlatClientDataProvider], #[code CTreeClientDataProvider]) and UI components powered by #[NuxtLink(to="/providers/composables/useVirtualDataset") useVirtualDataset] (#[code KDatatable], #[code KDataIterator], #[code KTree]).
								br
								| When #[code false] (zero-trust default), #[code useVirtualDataset] immediately evicts previous-page and off-screen decrypted rows from #[code deliveredRowsCache] and #[code deliveredIndexCache] on pagination switches, virtual-scroll window shifts, and component unmount while keeping multi-page/virtual selection tracking (#[code selectedRows], #[code selectAll], #[code unselectedRows], #[code isRowSelected]) intact without caching unselected off-screen rows.
								br
								| When #[code true], enables bounded LRU caching (capped by #[code maxDecryptedCacheSize]) for instant re-paging and local filtering/sorting while #[code allData] stays encrypted. Plaintext rows ingested via #[code setData()] or SSR hydration are cached immediately; pre-encrypted datasets are decrypted and cached lazily on demand.
						tr
							td maxDecryptedCacheSize
							td number
							td 5000
							td
								| Maximum number of decrypted rows retained in memory when #[code decryptedCache: true] is enabled (applies to both #[code AEncryptedClientProvider._decryptedCache] and #[code useVirtualDataset]'s #[code deliveredRowsCache]).
								br
								| Datasets larger than the cap stream cache misses via chunked on-the-fly decryption, and #[code useVirtualDataset] protects currently visible / active-page rows from LRU eviction.
						tr
							td searchIndex
							td boolean
							td undefined
							td Controls HMAC-SHA256 search indexing behavior. Set to #[code false] to suppress search-token generation even when #[code hmacKey] or field lists are present. Indexed fields must be explicitly declared via #[code blindIndexFields] and/or #[code trigramFields]; configuring #[code hmacKey] or #[code searchIndex: true] alone never auto-indexes every field in #[code fields].
						tr
							td hmacKey
							td string | CryptoKey | (() =&gt; Promise&lt;string | CryptoKey&gt;)
							td undefined
							td
								| Dedicated HMAC key used strictly for fields explicitly opted into #[code blindIndexFields] and/or #[code trigramFields] (independent of data encryption key for domain separation). Unlisted encrypted fields remain pure randomized AEAD ciphertext with zero companion search tokens.
								br
								strong 🔑 High-Entropy 256-Bit Secret Required: 
								| #[code hmacKey] must always be a cryptographically random 256-bit secret (a 32-byte #[code Uint8Array]/#[code Buffer], high-entropy random token, or pre-imported HMAC #[code CryptoKey]) — #[strong never] a human-chosen password. Deterministic string #[code hmacKey] derivation uses a constant domain salt (#[code katlux-blind-index-salt-v1]), so a weak human passphrase is vulnerable to offline dictionary attacks if a database dump leaks.
								br
								strong ⚠️ Client-Held Oracle Boundary: 
								| In client-side zero-knowledge search (#[code rewriteEncryptedFilters]), every authorized tenant session can invoke #[code hmacKey] as an HMAC query oracle (even with #[code extractable: false] under an active XSS). Model insider enumeration and web-origin JS integrity accordingly.
						tr
							td blindIndexFields
							td string[] | Record&lt;string, IBlindIndexFieldConfig | IBlindIndexKeyring&gt;
							td undefined
							td
								| Explicit opt-in list (derived from #[code hmacKey] into #[code *_bidx] columns) or per-field keyring map for deterministic HMAC-SHA256 equality search tokens (#[code ==], #[code !=], #[code in], #[code nin]). Fields omitted from this list receive zero blind-index tokens.
								br
								strong 📋 GDPR Pseudonymisation Note: 
								| #[code *_bidx] tokens are pseudonymised personal data under GDPR Art. 4(5)/Art. 32 (not anonymised under EDPB guidance); restrict strictly to high-entropy unique identifiers.
						tr
							td trigramFields
							td string[] | Record&lt;string, ITrigramFieldConfig | IBlindIndexKeyring&gt;
							td undefined
							td
								| Explicit opt-in list (derived from #[code hmacKey] into #[code *_trigrams] columns) or per-field keyring map for HMAC-SHA256 substring trigram search tokens (#[code contains], #[code like]). Fields omitted from this list receive zero trigram tokens.
								br
								strong 🚨 GDPR Art. 9 Prohibition: 
								| Per-row #[code *_trigrams] leak approximate length and character co-occurrence graphs vulnerable to auxiliary-dataset statistical reconstruction without #[code hmacKey]. Never enable #[code trigramFields] (or #[code rangeBuckets]) on GDPR Art. 9 special-category data; use pure unindexed #[code AES-256-GCM].
						tr
							td allowPlaintextServerFilter
							td boolean
							td false
							td Explicitly permits sending plaintext filters on encrypted fields in outbound server queries when no searchable encryption rewrite configuration is available (in non-strict mode). Defaults to fail-closed (#[code ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK]).
						tr
							td allowPlaintextServerSort
							td boolean
							td false
							td Explicitly permits forwarding server-side sort clauses on unindexed encrypted fields (in non-strict mode). Defaults to fail-closed (#[code ERR_ENCRYPTED_SORT_UNSUPPORTED]); encrypted fields with #[code rangeBuckets] / #[code shadowBuckets] are automatically rewritten to their companion bucket column.
						tr
							td preEncrypted
							td boolean
							td false
							td Informs the data provider that records arrive pre-encrypted as ciphertext envelopes; indexes #[code searchIndex] if configured and defers row decryption (including #[code decryptedCache] population during batch ingestion and SSR hydration) lazily on demand.
						tr
							td algorithm
							td 'AES-GCM' | string
							td 'AES-GCM'
							td Cryptographic algorithm identifier. AES-256-GCM provides authenticated encryption (integrity + confidentiality) with hardware acceleration on all modern runtimes.
						tr
							td customProvider
							td
								NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptionProvider
							td undefined
							td
								| Drop-in custom cipher adapter. Implement #[NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptionProvider] or subclass #[NuxtLink(to="/providers/classes/AEncryptionProvider") AEncryptionProvider] to swap in an alternative algorithm without changing any data provider or request code.
						tr
							td kdf
							td 'none' | 'pbkdf2' | 'hkdf'
							td 'pbkdf2'
							td
								| Key Derivation Function strategy for string key material (raw 32-byte #[code Uint8Array]/#[code Buffer] keys and native #[code CryptoKey] instances bypass KDF automatically).
								br
								strong 🔑 DEK vs. KEK Rule: 
								| Reserve #[code 'pbkdf2'] for Key Encryption Keys (KEKs) derived from human passphrases via #[code CKeyManager.deriveAuthAndEncryptionKeys]. For row, field, and datatable encryption, pass a raw 32-byte binary DEK or unwrapped non-extractable #[code CryptoKey] ADEK (or #[code 'hkdf'] for high-entropy machine secrets).
						tr
							td kdfIterations
							td number
							td 600,000
							td
								| Iteration count for PBKDF2 cipher key derivation and #[code CSearchIndex] / #[code computeBlindIndex] blind-index HMAC derivation (default: #[code 600,000] per OWASP, enforced #[code [1,000, maxAllowedIterations (1,000,000)]] without silent clamping). Saltless #[code PBKDF2]/#[code HKDF] envelopes throw #[code ERR_MISSING_KDF_SALT].
								br
								strong 💡 Edge / Serverless Recommendation (No Hardcoded Limit): 
								| #[code @katlux/providers] imposes no hardcoded edge limit — if no custom requirement is specified, use a raw 32-byte DEK / #[code CryptoKey] for record encryption, #[code 600,000] for browser/server user-passphrase KEK derivation, or #[code kdf: 'hkdf'] / #[code kdfIterations: 100_000] on capped edge runtimes (such as Cloudflare Workers at #[code 100,000]), and adjust freely for your own server or serverless environment.
						tr
							td maxSaltDerivations
							td number
							td 5 (strict) / 20 (non-strict)
							td
								| Batch PBKDF2 salt-derivation DoS budget cap (#[code DEFAULT_MAX_SALT_DERIVATIONS = 5] in #[code strict: true] mode; up to #[code 20] with serialized overflow queuing in non-strict mode). Exceeding the cap throws #[code ERR_KDF_SALT_LIMIT_EXCEEDED].
								br
								strong ⚠️ Multi-Session / Serverless Trap: 
								| Passing a passphrase string with #[code kdf: 'pbkdf2'] directly to row or datatable encryption causes every new provider instance (browser sessions, serverless cold starts, or #[code perRowSalt: true] migrations) to generate a distinct random 16-byte salt. Once a dataset spans more than 5 sessions (#[code strict: true]) or 20 sessions (non-strict), decrypting a single 25–50 row datatable page hits #[code ERR_KDF_SALT_LIMIT_EXCEEDED] and multi-second CPU latency. Encrypt rows with a raw 32-byte DEK or unwrapped #[code CryptoKey] ADEK instead.
						tr
							td kdfHash
							td 'SHA-256' | 'SHA-512'
							td 'SHA-256'
							td Cryptographic hash algorithm for PBKDF2 or HKDF.
						tr
							td kdfSalt
							td string
							td undefined
							td Optional fixed salt string. If omitted, a random 16-byte salt is generated per encryption and embedded in the envelope.
						tr
							td kid
							td string
							td undefined
							td Key Identifier tag embedded into ciphertext envelopes to facilitate multi-key rotation and KMS lookups.
						tr
							td aad
							td string | Uint8Array | Record&lt;string, unknown&gt;
							td undefined
							td Additional Authenticated Data (AAD) cryptographically bound to AES-GCM tags for tamper-proofing context metadata.
						tr
							td lazy
							td boolean
							td false
							td When #[code true], data row decryption is deferred until individual rows or fields are accessed.
						tr
							td sync
							td boolean
							td false
							td Forces synchronous encryption/decryption execution where supported by the underlying cipher provider (e.g. Node.js crypto).
						tr
							td valueEncryption
							td boolean
							td false
							td When enabled, encrypts primitive value payloads directly rather than whole record objects.
						tr
							td publicKey
							td string | CryptoKey
							td undefined
							td Public key for asymmetric or hybrid key agreement schemes (RSA / ECDH).
						tr
							td recipientPublicKey
							td string | CryptoKey
							td undefined
							td Recipient peer public key for ECDH shared secret derivation.
						tr
							td curve
							td 'P-256' | 'P-384' | 'P-521'
							td 'P-256'
							td Elliptic curve specification used with ECDH encryption providers.
						tr
							td info
							td string | Uint8Array
							td undefined
							td Context and application specific information string passed to HKDF key expansion.
						tr
							td pinningStore
							td IKeyPinningStore
							td undefined
							td Key-pinning store for Trust On First Use (TOFU) public key verification in asymmetric providers. Supplying pinning options without a backing store throws #[code ERR_KEY_PINNING_STORE_MISSING].
						tr
							td pinEntityId
							td string
							td undefined
							td Explicit non-empty peer/entity identifier required when #[code pinningStore] is configured (never defaults to #[code kid] or #[code 'default']).
						tr
							td senderPinEntityId
							td string
							td undefined
							td Optional dedicated entity identifier for pinning #[code senderVerifyPublicKey] on decryption (falls back to #[code pinEntityId]). Configuring #[code senderPinEntityId] without #[code senderVerifyPublicKey] fails closed with #[code ERR_SENDER_SIGNATURE_KEY_MISSING].
						tr
							td pinningOptions
							td Partial&lt;IVerifyAndPinOptions&gt;
							td undefined
							td Additional options forwarded to #[code CKeyManager.verifyAndPinKey] (#[code trustedAuthorities], #[code fetchAttestation], #[code onPinChange], #[code clockSkewMs]).
						tr
							td senderSigningPrivateKey
							td CryptoKey
							td undefined
							td Optional ECDSA private key used to sign outbound RSA/ECDH envelopes (binding AAD value, recipient, and freshness metadata).
						tr
							td senderVerifyPublicKey
							td CryptoKey
							td undefined
							td Optional ECDSA public key used to verify inbound RSA/ECDH envelopes. Configuring this key automatically enforces mandatory signature verification by default.
						tr
							td requireSenderSignature
							td boolean
							td true when senderVerifyPublicKey is set
							td Controls whether RSA/ECDH decryption rejects envelopes without a valid sender signature. Cannot be disabled under #[code strict: true] when #[code senderVerifyPublicKey] is configured.
						tr
							td recipientId
							td string
							td undefined
							td Optional explicit recipient identifier bound into outbound sender signatures and enforced on inbound verification (defaults to recipient public-key fingerprint).
						tr
							td signatureTtlMs
							td number
							td undefined
							td Optional TTL (ms) stamped as #[code signatureExpiresAt] on outbound signed envelopes.
						tr
							td maxSignatureAgeMs
							td number
							td undefined
							td Optional maximum allowed age (ms) for inbound signed envelopes.
						tr
							td signatureClockSkewMs
							td number
							td 300000
							td Clock skew tolerance (ms) for signature freshness validation.
						tr
							td signatureNow
							td number
							td Date.now()
							td Optional reference epoch timestamp (ms) for deterministic signature freshness checks.
						tr
							td rangeBuckets
							td
								| Record&lt;string, 
								NuxtLink(to="/providers/types/TRangeBucketConfig") TRangeBucketConfig
								| &gt;
							td undefined
							td Deterministic shadow-bucket range index configuration across encrypted numeric or date columns.
						tr
							td shadowBuckets
							td
								| Record&lt;string, 
								NuxtLink(to="/providers/types/TRangeBucketConfig") TRangeBucketConfig
								| &gt;
							td undefined
							td Alias for #[code rangeBuckets].
						tr
							td allowSensitiveBucket
							td boolean
							td false
							td Explicit opt-in required to use range bucketing on high-sensitivity fields (throws #[code ERR_RANGE_BUCKET_SENSITIVE_FIELD] otherwise).
						tr
							td rangeBucketPolicy
							td
								NuxtLink(to="/providers/interfaces/IRangeBucketPolicyOverride") IRangeBucketPolicyOverride
							td undefined
							td Schema/configuration-driven range bucket security policy override (#[code requireClassification] default #[code true], language-independent #[code fieldPolicies], #[code defaultMinStep], #[code defaultMaxBucketCount], #[code defaultAllowedDateGranularities]).
						tr
							td expectedTokenScheme
							td string | null
							td undefined
							td Expected canonical blind-index scheme identifier (#[code computeBlindIndexSchemeId]); throws #[code ERR_BIDX_SCHEME_MISSING] if empty/null or #[code ERR_BIDX_SCHEME_MISMATCH] on divergence.
						tr
							td persistedTokenScheme
							td string | null
							td undefined
							td Persisted blind-index scheme tag read from storage (#[code *_bidx_scheme]); validated fail-closed with #[code ERR_BIDX_SCHEME_MISSING], #[code ERR_BIDX_SCHEME_UNKNOWN], or #[code ERR_BIDX_SCHEME_MISMATCH] pointing to #[code reencryptDataset].
						tr
							td requireTokenScheme
							td boolean
							td false
							td When #[code true], requires an explicit #[code expectedTokenScheme] or #[code persistedTokenScheme] on outbound encrypted filter rewrites (throws #[code ERR_BIDX_SCHEME_MISSING] if absent).
						tr
							td allowUntaggedLegacyTokens
							td boolean
							td false
							td Explicit migration opt-out allowing precomputed encrypted rows without #[code *_scheme] metadata in #[code CSearchIndex] (default #[code false]: fails loudly at query time with #[code ERR_BIDX_SCHEME_MISSING] pointing to #[code reencryptDataset]).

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
							td Built-in AES-256-GCM hardware-accelerated cipher provider
						tr
							td
								NuxtLink(to="/providers/classes/AEncryptionProvider") AEncryptionProvider
							td Abstract Class
							td Foundational base class for custom encryption providers
						tr
							td
								NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptionProvider
							td Interface
							td Custom cipher adapter interface
						tr
							td
								NuxtLink(to="/providers/request/request-provider") RequestProvider
							td Class
							td HTTP engine accepting IProviderEncryptionOptions
						tr
							td
								NuxtLink(to="/providers/interfaces/IRequestOptions") IRequestOptions
							td Interface
							td Per-request options (includes encryption field)
						tr
							td
								NuxtLink(to="/providers/request/encryption") Payload Encryption Guide
							td Guide
							td Interactive demo and architecture walkthrough
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass">
.code-preview
	background: var(--bg-surface-secondary, rgba(0, 0, 0, 0.05))
	border: 1px solid var(--border-color, rgba(255, 255, 255, 0.1))
	border-radius: var(--border-radius-m, 6px)
	padding: 12px
	font-family: monospace
	font-size: 0.8rem
	overflow-x: auto
	margin: 0
</style>
