<template lang="pug">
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
						td Full SQL &amp; AST expressions (#[code =], #[code !=], #[code &lt;], #[code &gt;], #[code LIKE], #[code IN], Sorting, Grouping)
						td Zero confidentiality. Stored in cleartext, visible to database admins, dumps, and query logs.
						td #[strong Operational metadata &amp; relations]. Do not encrypt fields needed for heavy relational joins or non-sensitive filters.
					tr
						td
							strong Standard AES-256-GCM Envelope Encryption
						td Highly sensitive PII, passwords, private keys, medical notes, credit card CVVs, national IDs / document numbers / SSNs / tax IDs, phone numbers, rich text payloads (#[code medical_notes], #[code api_secret], #[code cvv], #[code ssn], #[code tax_id], #[code national_id], #[code phone_number])
						td High or Low
						td None (direct ciphertext storage only; decrypted in client memory or authorized application layer)
						td Zero index leakage. Randomized IV/nonce ensures identical plaintexts yield completely different ciphertexts. Immune to frequency analysis and offline enumeration.
						td #[strong Gold standard for confidential data]. Use whenever fields do not require server-side filtering, searching, or indexing.
					tr
						td
							strong Blind Index Equality Token (HMAC-SHA256)
						td Genuinely high-entropy, unguessable unique identifiers: #[code email], random #[code uuid], #[code external_token_id]
						td
							strong(style="color: var(--k-color-warning, #d97706);") High Entropy Only
						td Exact match (#[code ==], #[code !=], #[code IN], #[code NOT IN]) via B-Tree index on #[code *_bidx]
						td Deterministic token preserves equality and frequency distributions. Duplicates and recurring values are observable.
						td #[strong Use strictly for genuinely high-entropy unique identifiers]. Always isolate the HMAC key from the DEK. Never apply to low-cardinality fields or structured/bounded identifiers (national IDs, document numbers, SSNs, tax IDs, phone numbers) due to offline enumeration risk.
					tr
						td
							strong Trigram Substring Search
						td Long, high-entropy non-Art. 9 textual strings requiring substring queries: #[code full_name], #[code address_line], #[code company_name]
						td High to Medium
						td Substring / Contains search via GIN inverted index (#[code @&gt;] array containment) on #[code *_trigrams]
						td Leaks approximate string length and character co-occurrence graphs, enabling statistical reconstruction against auxiliary population datasets (e.g. employee or voter directories) from a leaked dump without #[code hmacKey].
						td #[strong Prohibited on GDPR Art. 9 special-category data] (medical, biometric, political, religious, criminal records — use pure unindexed #[code AES-256-GCM]). Enforce 3+ character minimum query length in client UI and never apply to small discrete enums.
					tr
						td
							strong Shadow Bucketing / Range Tokens
						td Coarse non-sensitive dates (#[code created_date_bucket] by year/quarter), non-PII metrics, or compliance-approved broad bands
						td Low to Medium
						td Range queries (#[code &gt;], #[code &lt;], #[code &gt;=], #[code &lt;=], #[code BETWEEN]) on discretized bucket values
						td Not IND-CPA / not zero-leakage. Reveals value frequency distributions, bucket ordering relations, and distribution profiles.
						td #[strong Prohibited on GDPR Art. 9 special-category data] and blocked by default on sensitive PII (#[code salary], #[code age], #[code birthDate], #[code creditScore], #[code ssn]). Prefer unindexed #[code AES-256-GCM] or explicit compliance-approved broad tiers / year granularity.

	KPanel
		template(#header) Threat Model: Low-Cardinality, Trigram Reconstruction &amp; GDPR Art. 9 Prohibitions
		p.security-callout.is-danger
			strong 🚨 Critical Vulnerability Warning: Never Blind-Index Low-Cardinality Fields or Index GDPR Art. 9 Special-Category Data
		p
			| Blind indexing uses a keyed cryptographic hash (HMAC-SHA256) without random IVs to ensure that identical plaintexts generate identical hash digests.
			| While computationally infeasible to reverse via brute-force, deterministic tokens #[strong preserve the exact frequency distribution of the underlying data].
		ul
			li
				strong How the Frequency Attack Works: 
				| If a low-cardinality field like #[code gender] ([M, F, O]), boolean flags (#[code true/false]), or #[code marital_status] is blind-indexed, an attacker with read access to the encrypted table needs #[strong zero cryptographic keys] to recover the data.
			li
				strong Auxiliary-Dataset Trigram Graph Reconstruction: 
				| Per-row #[code *_trigrams] arrays expose approximate string length and character co-occurrence graphs across rows. Even #[strong without] #[code hmacKey], an attacker holding a leaked database dump can match those trigram overlap graphs against auxiliary population datasets (such as public employee, customer, or voter directories) to reconstruct plaintexts statistically.
			li
				strong Explicit GDPR Article 9 Prohibition: 
				| #[strong Never enable #[code trigramFields] or #[code rangeBuckets] on GDPR Art. 9 special-category data] (medical/health records, biometric/genetic data, political opinions, religious beliefs, trade-union membership, sexual orientation, or criminal records). Store Art. 9 attributes as pure unindexed #[code AES-256-GCM] envelope ciphertext.
			li
				strong Safer Alternatives: 
				| Leave low-sensitivity categories in plaintext, or use standard envelope encryption (#[code AES-256-GCM]) combined with in-memory client filtering (#[code decryptedCache: true]).

	KPanel
		template(#header) Client-Held hmacKey Oracle &amp; Web-Origin JS Trust Boundary
		p.security-callout.is-warning
			strong ⚠️ Multi-User Client Search Boundary: Every Authorized Session Is an HMAC Query Oracle
		ul
			li
				strong Insider Threat &amp; Enumeration Boundary: 
				| In client-side zero-knowledge search (#[code rewriteEncryptedFilters] / #[code CSearchIndex]), every authorized tenant user's browser session holds or can invoke #[code hmacKey] to compute search tokens. A malicious or compromised tenant user who also obtains read access to ciphertext rows, companion #[code *_bidx]/#[code *_trigrams] columns, or API endpoints can use their session as an HMAC oracle to test candidate plaintexts across rows sharing that tenant #[code hmacKey].
			li
				strong XSS Oracle Access to Non-Extractable CryptoKeys: 
				| Importing #[code hmacKey] and DEKs with #[code extractable: false] prevents raw key exfiltration from DevTools, but an active XSS payload running in the same web origin can still invoke #[code crypto.subtle.sign] / #[code rewriteEncryptedFilters] as a live HMAC oracle (and decrypt authorized records) for the duration of the active session.
			li
				strong Web-Origin JS Bundle Integrity Assumption: 
				| Browser E2EE trusts the integrity of the served JavaScript bundle. A compromised server or CDN delivering tampered JS can intercept keys or plaintext before encryption; pair browser E2EE with strict CSP, Subresource Integrity (SRI), audited deployments, or native clients when host-compromise resistance is required.

	KPanel
		template(#header) GDPR Compliance Posture Mapping (Art. 32, Art. 34(3)(a), Art. 17)
		.matrix-table-wrapper
			table.api-table
				thead
					tr
						th Katlux Storage Mode
						th GDPR Art. 32 (Security of Processing)
						th GDPR Art. 34(3)(a) (Breach Safe Harbor)
						th GDPR Art. 17 (Right to Erasure / Backups)
				tbody
					tr
						td #[strong Unindexed AES-256-GCM Envelopes]
						td State-of-the-art authenticated encryption at rest &amp; in transit; zero index leakage. Required for #[strong Art. 9 special-category data].
						td Strongest unintelligibility posture when keys remain uncompromised outside the breached database (supports Art. 34(3)(a) exemption from individual notice; Art. 33 authority review still applies).
						td Per-tenant or per-subject ADEKs wrapped via #[code CKeyManager] enable #[strong crypto-shredding]: destroying all wrapped ADEK copies renders immutable backups cryptographically unrecoverable.
					tr
						td #[strong Blind Index (#[code *_bidx])]
						td #[strong Pseudonymisation (Art. 4(5)), NOT anonymisation] under EDPB guidance — because the controller/clients hold #[code hmacKey], #[code *_bidx] tokens remain regulated personal data.
						td Equality/frequency leakage can weaken unintelligibility claims if applied to low-cardinality or structured identifiers; restrict strictly to high-entropy unique IDs.
						td Destroy both the wrapped ADEK and the tenant/subject #[code hmacKey] (or rotate and drop historical keyring entries) so archived #[code *_bidx] tokens cannot be re-queried.
					tr
						td #[strong Trigrams (#[code *_trigrams]) &amp; Range Buckets (#[code *_bucket])]
						td Pseudonymised search metadata with structural leakage (co-occurrence graphs, length, ordering, distribution). #[strong Prohibited on Art. 9 data.]
						td Auxiliary-dataset reconstruction and distribution profiling weaken Art. 34(3)(a) safe-harbor claims on sensitive attributes; avoid indexing sensitive PII.
						td Destroy wrapped ADEKs and #[code hmacKey]; note that structural bucket/trigram metadata in historical backups still carries statistical leakage until backup retention expires.

	KPanel
		template(#header) Client &amp; Component Decrypted Row Lifecycle (decryptedCache)
		p
			| Client providers (#[code AEncryptedClientProvider]) and virtualized UI components (#[code KDatatable], #[code KDataIterator], #[code KTree] via #[NuxtLink(to="/providers/composables/useVirtualDataset") useVirtualDataset]) enforce a synchronized decrypted-memory lifecycle:
		ul
			li
				strong Zero-Trust Default (#[code decryptedCache: false]): 
				| Bulk dataset storage remains encrypted in RAM. Only the active page or visible virtual-scroll window is decrypted on demand; switching pages, scrolling rows out of the viewport buffer, or unmounting the component immediately evicts off-screen decrypted rows from #[code deliveredRowsCache] and #[code deliveredIndexCache].
			li
				strong Selection Without Unselected Cache Retention: 
				| Multi-page and virtual selection (#[code selectedRows], #[code selectAll], #[code unselectedRows], #[code isRowSelected]) continues to track selected rows accurately across page switches and scroll windows without keeping unselected off-screen decrypted rows cached in component RAM.
			li
				strong Opt-In Bounded LRU Cache (#[code decryptedCache: true]): 
				| Retains visited decrypted rows up to #[code maxDecryptedCacheSize] (default #[code 5000]) across both provider and component caches while protecting currently visible rows from eviction.

	KPanel
		template(#header) Edge &amp; Serverless Runtimes (Cloudflare Workers): Zero-Knowledge E2EE vs. Edge-Assisted Encryption
		p.security-callout.is-warning
			strong ⚠️ Trust-Boundary Rule: Putting Data Keys or #[code hmacKey] in Worker Secrets Is Server-Managed Encryption — NOT Zero-Knowledge E2EE
		p
			| Deploying on stateless V8 isolate runtimes (such as Cloudflare Workers / Pages Functions #[code workerd]) supports two distinct cryptographic trust models. Keep them strictly separated so edge deployments never drift away from zero-knowledge guarantees:
		ul
			li
				strong 1. True Zero-Knowledge E2EE (Recommended Primary Architecture): 
				| The Cloudflare Worker holds #[strong zero Data Encryption Keys (DEKs) and zero blind-index #[code hmacKey]s], and leaves #[code decryptOnSSR: false] (default). All AEAD encryption/decryption and #[code rewriteEncryptedFilters] token computation execute strictly in the authorized user's browser using client-held keys (#[code CKeyManager.unwrapAccountKeyForUser] or passphrase/passkey-derived KEKs). The Worker only authenticates the session and relays/queries opaque #[code __encrypted: true] envelopes and #[code *_bidx] / #[code *_trigrams] hashes — preserving zero-knowledge confidentiality even if Worker secrets or databases are breached, spending zero Worker CPU budget on KDFs, and avoiding multi-isolate key drift.
			li
				strong 2. Edge-Assisted / Server-Managed Encryption (Trusted-Server Boundary Only): 
				| Only when your threat model intentionally permits the edge tier to encrypt or decrypt at rest/in transit (non-zero-knowledge), enforce four mandatory #[code workerd] invariants: (a) #[strong never call #[code crypto.getRandomValues()], #[code CKeyManager.generate*], #[code fetch()], or timers in global module scope] — resolve keys and invoke ciphers lazily inside request handlers (#[code defineEventHandler]); (b) #[strong fail closed when secret bindings are missing] — never fall back to random in-memory keys across stateless isolates; (c) #[strong use #[NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") CWebCryptoEncryptionProvider]] (standard #[code crypto.subtle]) rather than Node-only #[code CNodeCryptoEncryptionProvider]; and (d) #[strong respect Worker CPU &amp; PBKDF2 caps] by supplying raw 32-byte binary DEKs (#[code Uint8Array]) or #[code kdf: 'hkdf'] (or #[code kdfIterations: 100_000] where #[code workerd] caps WebCrypto PBKDF2).

	KPanel
		template(#header) Negated-Search Performance Trade-Off (Zero-Knowledge Search Limitation)
		p
			| Negated trigram and range-bucket filters (#[code not], #[code nor], #[code nand] with approximate descendants, scalar #[code nin]/#[code notin] substring inputs, negated range operators, and unbounded bucket-only #[code !=]/#[code nin]) cannot execute as exact server-side negations because those indexes are candidate supersets. They fall back to a match-all Stage-1 filter (#[code { operator: 'and', field: [], active: true }]) with zero query-term leakage and client-side verification, scanning #[code ≈ pageSize / p] rows per page (rare negated term: ~51 rows at #[code pageSize = 50], #[code p = 0.99]; very common 95% term: ~1,000 rows, hitting default #[code maxCandidateRefillPages = 3] for short pages and approximate #[code rowCount]). Parallel refill (#[code candidateRefillConcurrency]) lowers round-trip latency, #[strong not] rows scanned. By contrast, negated #[strong blind-index equality] (#[code !=]/#[code ne]/#[code nin] with #[code Array]/#[code Set] on #[code *_bidx]) is exact on the server without match-all cost (aside from #[code null] or sub-#[code minSearchLength] inputs). Mitigate by pairing negations with positive server-evaluable #[code AND] clauses, using keyset pagination in backend handlers for large tables, avoiding common-term negation, keeping #[code decryptOnSSR: false], and choosing a sensible #[code minSearchLength]. See #[NuxtLink(to="/providers/encryption/blind-index-search") Multi-KID Blind Index Search] for the full worked example and limits.
</template>

<style lang="scss" scoped>
.matrix-table-wrapper {
	overflow-x: auto;
}

.security-callout {
	padding: 10px 14px;
	border-radius: var(--border-radius-md, 6px);
	margin-bottom: 12px;
	font-size: 0.92rem;

	&.is-danger {
		color: var(--k-color-error, #ef4444);
		background: rgba(239, 68, 68, 0.1);
	}

	&.is-warning {
		color: var(--k-color-warning, #d97706);
		background: rgba(217, 119, 6, 0.1);
	}
}
</style>

