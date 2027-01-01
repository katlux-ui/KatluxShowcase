<template lang="pug">
h1 Multi-KID Blind Index Search
p.api-description Privacy-preserving encrypted search and filter rewriting across multi-KID keyrings. Enables exact match and substring queries on encrypted records via deterministic HMAC-SHA256 tokens and Bloom trigram indexing without decrypting the dataset.

p
	NuxtLink(to="/providers/classes/CKeyManager") 🔑 CKeyManager
	|  · 
	NuxtLink(to="/providers/encryption/migration") 🚀 Re-encryption Migration
	|  · 
	NuxtLink(to="/providers/encryption/key-pinning") 📌 Key Pinning
	|  · 
	NuxtLink(to="/providers/encryption/wire-format") 🌐 Wire Format &amp; Interop Spec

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
							li #[strong No Database Plaintext (At Rest)]: Searches operate strictly on one-way cryptographic tokens stored in the database. The live demos use public sandbox keys, not a production key-management pattern.
							li #[strong Query Filter Rewriting]: Transforms standard #[code { field: { email: 'alice@securesuite.io' } }] into candidate token sets using #[code EDataFilterOperator.In] across all keyring KIDs.
							li #[strong Turkish &amp; Unicode Normalization]: Normalizes accents and locale rules (dotted/dotless 'i', case folding) before token hashing.
							li #[strong Versioned Token &amp; Fail-Closed Scheme Verification]: Persists #[code *_bidx_version] and #[code *_bidx_scheme] metadata by default during #[code reencryptDataset] / #[code reencryptBatch]. Query-time readers (#[code CSearchIndex], #[code rewriteEncryptedFilters], #[code verifyRowBlindIndexScheme]) fail loudly with coded errors (#[code ERR_BIDX_SCHEME_MISSING], #[code ERR_BIDX_SCHEME_UNKNOWN], #[code ERR_BIDX_SCHEME_MISMATCH]) pointing to #[code reencryptDataset] whenever legacy untagged, legacy-unframed, or drifted tokens are queried (see the #[NuxtLink(to="/providers/encryption/migration") Version Migration Guide]).
							li #[strong High-Entropy 256-Bit #[code hmacKey] Requirement]: Always provision #[code hmacKey] as a cryptographically random 256-bit secret (32-byte #[code Uint8Array]/#[code Buffer], random high-entropy secret, or pre-imported HMAC #[code CryptoKey]) — never a human-chosen passphrase. Deterministic string #[code hmacKey] derivation uses a constant domain salt (#[code katlux-blind-index-salt-v1]), which makes weak human passphrases vulnerable to offline dictionary attacks if a database dump leaks.
							li #[strong High-Entropy Fields Only (Threat Model)]: Blind indexing leaks frequency distributions. Never apply to low-cardinality columns (gender, status, booleans) or structured/bounded identifiers (national IDs, document numbers, SSNs, tax IDs, phone numbers). See the #[strong Field Suitability] tab for full matrix.
							li #[strong Cross-Language External Writers (#[code lp1] &amp; Raw 32-Byte Keys)]: External Python, Go, Rust, or ETL workers writing #[code *_bidx] / #[code *_trigrams] columns must match NFKC + locale normalization, UTF-8 byte-length #[code lp1] framing (#[code "${byteLen(kid)}:${kid}|${byteLen(field)}:${field}|${byteLen(type)}:${type}|${byteLen(val)}:${val}"]), and use raw 32-byte binary HMAC keys (or replicate the two-stage #[code katlux-blind-index-salt-v1] PBKDF2 → HKDF derivation). See the #[NuxtLink(to="/providers/encryption/wire-format") Cross-Language Wire Format &amp; Interop Specification].

					KPanel
						template(#header) Live Multi-KID Blind Index Search Sandbox
						DemoCryptoNotice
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
									table.data-table(aria-label="Encrypted Dataset Results")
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

	KTabItem(title="Field Suitability Matrix & Threat Model")
		KGrid(direction="column" gap="1.5rem")
			KPanel
				template(#header) Field Suitability Matrix ("Hangi Alanlar İçin?")
				p
					| Choosing the right encryption strategy requires balancing #[strong query utility] against #[strong information leakage].
					| Deterministic blind indexing improves searchable convenience but leaks equality and frequency distributions.
				p
					| Review this matrix before defining encrypted columns or creating search indices:

				.matrix-cards-grid
					.matrix-card
						.strategy-header
							strong Plaintext / Unencrypted
							span.entropy-badge Public / Any Entropy
						p.strategy-desc #[strong Suitable For:] Public IDs, system timestamps, foreign keys, non-sensitive categories (#[code id], #[code created_at], #[code status], #[code role]).
						p.strategy-query #[strong Queries:] Full SQL &amp; AST expressions (#[code =], #[code !=], #[code <], #[code >], #[code LIKE], #[code IN], Sorting, Grouping).
						p.strategy-leakage #[strong Information Leakage:] Zero confidentiality. Stored in cleartext, visible to database admins, dumps, and query logs.
						p.strategy-rec #[strong Recommendation:] #[strong Operational metadata &amp; relations]. Do not encrypt fields needed for heavy relational joins or non-sensitive filters.

					.matrix-card
						.strategy-header
							strong Standard AES-256-GCM Envelope Encryption
							span.entropy-badge High or Low Entropy
						p.strategy-desc #[strong Suitable For:] Highly sensitive PII, passwords, private keys, medical notes, credit card CVVs, national IDs / document numbers / SSNs / tax IDs, phone numbers, rich text payloads (#[code medical_notes], #[code api_secret], #[code cvv], #[code ssn], #[code tax_id], #[code national_id], #[code phone_number]).
						p.strategy-query #[strong Queries:] None (direct ciphertext storage only; decrypted in client memory or authorized application layer).
						p.strategy-leakage #[strong Information Leakage:] Zero index leakage. Randomized IV/nonce ensures identical plaintexts yield completely different ciphertexts. Immune to frequency analysis and offline enumeration.
						p.strategy-rec #[strong Recommendation:] #[strong Gold standard for confidential data]. Use whenever fields do not require server-side filtering, searching, or indexing.

					.matrix-card
						.strategy-header
							strong Blind Index Equality Token (HMAC-SHA256)
							span.entropy-badge.warning High Entropy Only
						p.strategy-desc #[strong Suitable For:] Genuinely high-entropy, unguessable unique identifiers: #[code email], random #[code uuid], #[code external_token_id].
						p.strategy-query #[strong Queries:] Exact match (#[code ==], #[code !=], #[code IN], #[code NOT IN]) via B-Tree index on #[code *_bidx].
						p.strategy-leakage #[strong Information Leakage:] Deterministic token preserves equality and frequency distributions. Duplicates and recurring values are observable.
						p.strategy-rec #[strong Recommendation:] #[strong Use strictly for genuinely high-entropy unique identifiers]. Always isolate the HMAC key from the DEK. Never apply to low-cardinality fields or structured/bounded identifiers (national IDs, document numbers, SSNs, tax IDs, phone numbers), whose predictable formats expose deterministic tokens to offline enumeration attacks.

					.matrix-card
						.strategy-header
							strong Trigram Substring Search
							span.entropy-badge.warning High to Medium Entropy (No Art. 9)
						p.strategy-desc #[strong Suitable For:] Long, high-entropy non-Art. 9 textual strings requiring substring queries: #[code full_name], #[code address_line], #[code company_name].
						p.strategy-query #[strong Queries:] Substring / Contains search via GIN inverted index (#[code @>] array containment) on #[code *_trigrams].
						p.strategy-leakage #[strong Information Leakage:] Leaks approximate string length and character co-occurrence graphs, enabling statistical reconstruction against auxiliary population datasets (e.g. employee or voter directories) from a leaked dump without #[code hmacKey].
						p.strategy-rec #[strong Recommendation:] #[strong Prohibited on GDPR Art. 9 special-category data] (medical, biometric, political, religious, criminal records — use pure unindexed #[code AES-256-GCM]). Enforce 3+ character minimum query length in client UI and never apply to small discrete enums.

					.matrix-card
						.strategy-header
							strong Deterministic Shadow-Bucket Range Index
							span.entropy-badge.warning Low to Medium Entropy (No Art. 9)
						p.strategy-desc #[strong Suitable For:] Coarse non-sensitive dates (#[code created_date_bucket] by year/quarter), non-PII metrics, or compliance-approved broad financial bands.
						p.strategy-query #[strong Queries:] Range queries (#[code >], #[code <], #[code >=], #[code <=], #[code BETWEEN]) on discretized bucket tokens (#[code ERR_BUCKET_STEP_TOO_NARROW] below width 100).
						p.strategy-leakage #[strong Information Leakage:] Not IND-CPA / not zero-leakage. Reveals value frequency distributions, bucket ordering relations, and empirical distribution profiles.
						p.strategy-rec #[strong Recommendation:] #[strong Prohibited on GDPR Art. 9 special-category data] and blocked by default on sensitive PII (#[code salary], #[code age], #[code birthDate], #[code creditScore], #[code ssn]). Prefer unindexed #[code AES-256-GCM] or explicit compliance-approved broad $25,000+ tiers / year dates.

			KPanel
				template(#header) Threat Model: Low-Cardinality &amp; Frequency Analysis Attacks
				p.security-warning-sandbox(style="color: var(--k-color-error, #ef4444); background: rgba(239, 68, 68, 0.1); padding: 10px 14px; border-radius: 6px; margin-bottom: 12px; font-size: 0.92rem;")
					strong 🚨 Critical Vulnerability Warning: Never Blind-Index Low-Cardinality Fields
				p
					| Blind indexing uses a keyed cryptographic hash (HMAC-SHA256) without random IVs so identical search terms produce identical tokens.
					| Deterministic tokens #[strong preserve the exact frequency distribution of the underlying data].
				ul
					li
						strong Frequency Analysis Attack: 
						| In low-cardinality columns (e.g. #[code gender] [M/F/O], #[code status] ['active', 'inactive'], boolean flags), an attacker who accesses the database or query stream needs #[strong no HMAC key] to decrypt the values.
					li
						strong Demographic Rank Correlation: 
						| By ranking token frequencies against known population statistics (~50.5% female vs 49.5% male), the attacker instantly recovers every row's plaintext value.
					li
						strong Minimum Cardinality Threshold: 
						| Never create a blind index on a column with fewer than #[strong 1,000 distinct possibilities] in the domain, or on predictable dictionary values.
					li
						strong Recommended Pattern: 
						| Keep low-sensitivity category flags in plaintext, or use standard AES-256-GCM envelope encryption with client in-memory filtering (#[code decryptedCache: true]).

			KPanel
				template(#header) Controlled Information Leakage &amp; The 4 Opt-In Feature Toggles
				p.security-warning-sandbox(style="color: var(--k-color-warning, #d97706); background: rgba(217, 119, 6, 0.1); padding: 10px 14px; border-radius: 6px; margin-bottom: 12px; font-size: 0.92rem;")
					strong ⚠️ Searchable Encryption Security Notice: All Features Are Opt-In
				p
					| In enterprise searchable encryption, zero leakage and performant search over ciphertext cannot coexist. Katlux provides four explicit feature dials so you control exactly what is exposed:
				ul
					li
						strong 1. blindIndex (Exact Match):
						|  Enables #[code ==], #[code !=], #[code IN], #[code NIN]. #[em Controlled Leak:] Preserves equality and frequency. Forbidden on low-cardinality fields.
					li
						strong 2. trigrams (Substring &ge; minSearchLength, default 3 normalized chars):
						|  Enables #[code contains] and #[code like]. #[code minSearchLength] (effective floor #[code 3]) is enforced #[strong after normalization] (NFKC, trimming, case/locale/ASCII folding, custom #[code normalizer]): terms at or above the limit (including exactly 3 normalized chars) run trigram matching, while shorter normalized terms throw #[code ERR_TRIGRAM_QUERY_TOO_SHORT] in #[code rewriteEncryptedFilters] and defer to Stage-2 post-decryption verification in #[code CSearchIndex]. #[em Controlled Leak:] Exposes substring overlaps and approximate word lengths.
					li
						strong 3. rangeBuckets (Deterministic Shadow-Bucket Range Index):
						|  Enables #[code &lt;], #[code &lt;=], #[code &gt;], #[code &gt;=], #[code between]. #[em Controlled Leak:] Not zero-leakage — reveals value frequency distributions, bucket order relations, and distribution profiles. Fails closed with #[code ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD] unless every bucketed field declares an explicit #[code sensitivity] (#[code 'standard'] or a sensitive class) via config or #[code rangeBucketPolicy.fieldPolicies] (legacy migration opt-out: #[code rangeBucketPolicy: { requireClassification: false }]). Micro-buckets (&lt; 100), bucket counts exceeding #[code DEFAULT_MAX_BUCKET_COUNT] (200 — checked upfront on bounded domains and across observed indexed/resolved buckets on open-ended stepped ranges unless #[code allowNarrowStep: true]), and fine date granularities (#[code 'day'], #[code 'week']) throw #[code ERR_BUCKET_STEP_TOO_NARROW]; non-finite tier thresholds (#[code NaN]/#[code Infinity]) throw #[code ERR_BUCKET_INVALID_THRESHOLDS]. Avoid fine buckets on sensitive PII (#[code salary], #[code age], #[code birthDate], #[code creditScore]).
					li
						strong 4. decryptedCache (Client Memory Cache):
						|  Enables instant re-paging without re-running WebCrypto decryption. #[em Controlled Leak:] Decrypted rows remain in browser RAM until page unmount. Disabled by default.

			KPanel
				template(#header) Client-Side Zero-Bulk Plaintext in Memory &amp; Lazy Decryption
				p
					| Client-side data providers (#[code CFlatClientDataProvider], #[code CTreeClientDataProvider]) #[strong never hold bulk decrypted data in memory]:
				ul
					li #[strong Encrypted Ingest]: The entire dataset remains AES-256 ciphertext in #[code allData] in browser RAM, with client-side #[code CSearchIndex] indexing chunked across event-loop ticks to avoid UI stalls.
					li #[strong Compact Token Interning &amp; Bounded Memoization]: #[code CSearchIndex] deduplicates repeated #[code (field, trigram)] and #[code (field, term)] HMAC-SHA256 derivations via bounded LRU caches (#[code maxTokenCacheSize], default #[code 16384], purged on #[code clearKeys()]/#[code dispose()]) and stores compact interned #[code Uint32Array] token IDs inside a #[code WeakMap] instead of duplicating 64-char hex strings per row.
					li #[strong Ciphertext Filtering]: Filtering operates on cryptographic HMAC tokens and bucket tags via #[code CSearchIndex].
					li #[strong On-The-Fly Decryption]: Only the requested visible page slice (e.g. 20 rows) is decrypted during #[code loadPageData()].
					li #[strong False-Positive Pruning]: Decrypted page rows are immediately pruned via #[code verifyDecryptedRows()] to eliminate candidate bucket overflows.
					li #[strong Automatic Garbage Collection]: Previously viewed page rows are discarded from memory upon navigation unless #[code decryptedCache: true] is explicitly enabled.

			KPanel
				template(#header) Auxiliary-Dataset Trigram Reconstruction &amp; GDPR Art. 9 Prohibition
				p.security-callout.is-danger
					strong 🚨 GDPR Art. 9 Prohibition: Never Enable trigramFields or rangeBuckets on Special-Category Data
				ul
					li
						strong Co-Occurrence Graph Leakage (Without #[code hmacKey]): 
						| Per-row #[code *_trigrams] arrays reveal approximate string length and character co-occurrence graphs across rows. Even #[strong without] #[code hmacKey], an attacker with a leaked database dump can align those trigram adjacency/overlap graphs against auxiliary population datasets (such as public employee, customer, or voter directories) to statistically reconstruct plaintexts.
					li
						strong Explicit Art. 9 Prohibition: 
						| Never enable #[code trigramFields] or #[code rangeBuckets] on #[strong GDPR Article 9 special-category data] (medical/health records, biometric or genetic data, political opinions, religious or philosophical beliefs, trade-union membership, sexual orientation, or criminal/offence records). Store Art. 9 fields as pure unindexed #[code AES-256-GCM] envelope ciphertext.

			KPanel
				template(#header) Multi-User Client-Held hmacKey Oracle &amp; Web-Origin JS Trust Boundary
				p.security-callout.is-warning
					strong ⚠️ Client-Side Zero-Knowledge Search Boundary: Every Authorized Session Is an HMAC Oracle
				ul
					li
						strong Insider Enumeration Risk: 
						| In client-side zero-knowledge search (#[code rewriteEncryptedFilters] / #[code CSearchIndex]), every authorized tenant user's browser session holds or can invoke #[code hmacKey] to compute search tokens. If a malicious or compromised tenant user also obtains access to ciphertext rows, companion #[code *_bidx]/#[code *_trigrams] columns, or API query endpoints, they can use their session as an HMAC query oracle against other rows sharing the same tenant #[code hmacKey].
					li
						strong XSS Oracle on Non-Extractable #[code CryptoKey]s: 
						| Even when #[code hmacKey] and DEKs are imported with #[code extractable: false], an active XSS vulnerability in the browser origin can still invoke #[code crypto.subtle.sign] / #[code rewriteEncryptedFilters] as an HMAC oracle (and decrypt authorized records) for the lifetime of the active session without exporting raw key bytes.
					li
						strong Web-Origin JS Bundle Integrity Assumption: 
						| Browser-based E2EE assumes the integrity of the served web-origin JavaScript bundle. A compromised server or CDN serving tampered JS can intercept keys or plaintext prior to encryption — enforce strict CSP, Subresource Integrity (SRI), signed/audited deployments, or native clients where host-compromise resistance is required.

			KPanel
				template(#header) GDPR Compliance Posture Mapping (Art. 32, Art. 34(3)(a), Art. 17)
				.dataset-table-wrapper
					table.data-table
						thead
							tr
								th Storage Mode
								th GDPR Art. 32 (Security of Processing)
								th GDPR Art. 34(3)(a) (Breach Safe Harbor)
								th GDPR Art. 17 (Right to Erasure / Backups)
						tbody
							tr
								td #[strong Pure Unindexed AES-256-GCM]
								td Strong authenticated encryption at rest &amp; in transit; zero index leakage. Mandatory for #[strong Art. 9 special-category data].
								td Strongest unintelligibility posture when keys remain uncompromised outside the breached database (supports Art. 34(3)(a) individual-notice safe harbor; Art. 33 authority assessment still applies).
								td Per-tenant or per-subject ADEKs wrapped via #[code CKeyManager] enable #[strong crypto-shredding]: destroying all wrapped ADEK copies renders immutable backups unrecoverable.
							tr
								td #[strong Blind Index (#[code *_bidx])]
								td #[strong Pseudonymisation (Art. 4(5)), NOT anonymisation] under EDPB guidance — because the controller/clients hold #[code hmacKey], #[code *_bidx] tokens remain regulated personal data.
								td Frequency/equality leakage can undermine unintelligibility claims if applied to low-cardinality or structured identifiers; restrict strictly to high-entropy unique identifiers.
								td Destroy both the wrapped ADEK and tenant/subject #[code hmacKey] (or rotate and drop historical keyring entries) so archived #[code *_bidx] tokens cannot be re-queried.
							tr
								td #[strong Trigrams (#[code *_trigrams]) &amp; Range Buckets (#[code *_bucket])]
								td Pseudonymised search metadata with structural leakage (co-occurrence graphs, length, ordering, distribution). #[strong Prohibited on Art. 9 data.]
								td Auxiliary-dataset reconstruction and distribution profiling weaken Art. 34(3)(a) safe-harbor claims on sensitive attributes.
								td Destroy wrapped ADEKs and #[code hmacKey]; structural trigram/bucket metadata in immutable backups retains statistical leakage until backup retention expires.

			KPanel
				template(#header) Component Decrypted Row Eviction &amp; Selection Lifecycle
				p
					| Searchable encryption keeps bulk datasets encrypted at rest in browser RAM while #[NuxtLink(to="/providers/composables/useVirtualDataset") useVirtualDataset] (#[code KDatatable], #[code KDataIterator], #[code KTree]) synchronizes component-level row caches with #[code encryption.decryptedCache]:
				ul
					li #[strong Off-Screen &amp; Page-Switch Eviction (#[code decryptedCache: false] default):] Switching pages, shifting the virtual scroll window, or unmounting evicts previous-page and off-screen decrypted rows from #[code deliveredRowsCache] and #[code deliveredIndexCache], re-decrypting on demand if scrolled back into view.
					li #[strong Bounded LRU Retention (#[code decryptedCache: true]):] Opting in retains visited decrypted rows up to #[code maxDecryptedCacheSize] (default #[code 5000]) without evicting currently visible rows.
					li #[strong Selection State Preservation:] Multi-page and virtual selection (#[code selectedRows], #[code selectAll], #[code unselectedRows], #[code isRowSelected]) stays accurate across page and window transitions without retaining unselected off-screen decrypted rows in the delivery cache.
					li #[strong Server-Side Bounded Parallel Candidate Refills:] When server providers (#[code CFlatServerDataProvider], #[code CAPIFlatServerDataProvider], #[code CTreeServerDataProvider], #[code CAPITreeServerDataProvider]) verify candidate supersets (trigrams, range buckets, or negated filters rewritten to match-all), total refill pages per fill are capped by #[code maxCandidateRefillPages] (default #[code 3], hard cap #[code 20]). Cold-start requests fetch page 1 first to discover #[code serverRowCount]; subsequent offset-based refill pages run concurrently up to #[code candidateRefillConcurrency] (default #[code 2], hard cap #[code 10]; set to #[code 1] for strictly sequential refills), keeping identical outbound filters, tokens, and sort payloads while committing strictly in ascending page order with atomic rollback on error or abort. Parallel refill reduces wall-clock latency (fewer sequential round trips), #[strong not] the number of rows scanned, decrypted, or transferred.

			KPanel
				template(#header) Negated-Search Performance Characteristics &amp; Cost Model
				p.security-callout.is-warning
					strong ⚠️ Documented Limitation of Zero-Knowledge Search: No Server-Side Exact Negation on Candidate Supersets
				p
					| Trigram substring indexes (#[code *_trigrams]) and range-bucket indexes (#[code *_bucket]) are #[strong candidate supersets] — rows may share query trigrams or sit in the same coarse boundary bucket without matching the plaintext predicate (and #[code null]/missing values have no bucket). Negating a superset turns it into a subset and would silently drop valid rows. Consistent with client-side candidate-verification designs in comparable zero-knowledge search systems, Katlux rewrites approximate negated filters to a match-all Stage-1 filter (#[code { operator: 'and', field: [], active: true }]) and verifies decrypted candidates on the client.
				ul
					li #[strong Operators That Trigger Match-All Fallback:] #[code not] over trigram substring (#[code contains], #[code like]) or range-bucket predicates (#[code &lt;], #[code &lt;=], #[code &gt;], #[code &gt;=], #[code between], or bucket-only #[code ==]/#[code in]); #[code nin]/#[code notin] with a scalar substring string on a trigram-indexed field (for exact negated #[code !=]/#[code ne]/#[code nin] behavior, see the blind-index note below); #[code nor] and #[code nand] when any descendant is an approximate encrypted filter (De Morgan's Law rewrites #[code NOR(a, b)] → #[code AND(¬a, ¬b)] so match-all leaves drop while exact sibling clauses still run on the server, whereas #[code NAND(a, b)] → #[code OR(¬a, ¬b)] collapses the entire #[code OR] to match-all if any child falls back); and bucket-only #[code !=]/#[code nin] on an unbounded domain without #[code knownBuckets] (bounded/#[code tier]/#[code knownBuckets] bucket-only negation emits #[code IN &lt;all buckets&gt;], still requiring client verification).
					li #[strong What Is &amp; Is Not Sent to the Server:] #[em Not sent] for the negated approximate clause: no plaintext value, no search term, no trigram hashes, and no range-bucket tokens (zero query-term leakage for that clause). #[em Sent:] the match-all AST node (plus any exact sibling clauses in an #[code AND]/#[code NOR] tree), pagination parameters, and allowed sort clauses — transmitted via #[code POST] JSON body by default whenever active filters or sorts reference encrypted fields.
					li #[strong Exact Negated Blind-Index Equality (No Match-All Cost):] On a blind-index (#[code *_bidx]) field, #[code !=]/#[code ne]/#[code nin] with an #[code Array] or #[code Set] input (and #[code not] over #[code ==]/#[code in] with an #[code Array]/#[code Set] input) expands to an exact server-side #[code NotIn] over deterministic HMAC-SHA256 tokens across all #[code active] and #[code search-only] keyring KIDs. It executes via index without match-all fallback or candidate-refill scanning (except when #[code null] is included or a string normalizes shorter than #[code minSearchLength], which enables post-decryption verification).
					li #[strong Null Filter &amp; Write-Path Semantics:] On #[code *_bidx] and #[code *_bucket] columns, #[code == null]/#[code in [null]] and #[code != null]/#[code nin [null]] rewrite to explicit null equality/inequality (never empty #[code IN []]/#[code NIN []]), scalar #[code in null]/#[code undefined] emits match-none (#[code { operator: 'nand', field: [], active: true }]) and scalar #[code nin null]/#[code undefined] emits match-all (#[code { operator: 'and', field: [], active: true }]) matching #[code compareIn]; trigram-only fields reject equality/array null with #[code ERR_BIDX_UNSUPPORTED_OPERATOR] and #[code contains]/#[code like null] with #[code ERR_TRIGRAM_QUERY_TOO_SHORT] (match-all when negated). Make #[code *_bidx] and #[code *_bucket] nullable when plaintext can be #[code null] (#[code reencryptBatch]/#[code reencryptDataset] store #[code null] for encrypted #[code null]/#[code undefined] envelopes while keeping #[code ''] as #[code '']; direct writers calling #[code computeWriteBlindIndex(null)] or #[code computeRangeBucketUnchecked(null)] must map #[code '']/#[code undefined] to SQL #[code NULL]).
					li #[strong Scan Cost Formula:] Expected rows scanned per page is #[code ≈ pageSize / p], where #[code p] is the fraction of server-returned rows that #[em pass] the negated filter. Cost depends on how common the negated term is — #[strong not on total table size] (assuming efficient server pagination).
				.dataset-table-wrapper
					table.data-table
						thead
							tr
								th Scenario (10,000,000 rows, pageSize = 50)
								th Term Frequency
								th Pass Rate (p)
								th Expected Rows Scanned / Page
								th Outcome with Default maxCandidateRefillPages = 3 (150 rows max)
						tbody
							tr
								td #[strong Rare negated term]
								td 1% contain term
								td 0.99
								td ~51 rows (~1–2 server pages)
								td Full 50-row page; behaves nearly like normal paging.
							tr
								td #[strong Common negated term]
								td 50% contain term
								td 0.50
								td ~100 rows (~2 server pages)
								td Usually fills 50 rows within the 3-page budget.
							tr
								td #[strong Very common negated term]
								td 95% contain term
								td 0.05
								td ~1,000 rows (~20 server pages)
								td Hits 3-page cap (150 scanned) → #[strong short page] (~7–8 rows); even hard cap 20 scans 1,000 rows per page.
							tr
								td #[strong Ubiquitous negated term]
								td 99.5% contain term
								td 0.005
								td ~10,000 rows (~200 server pages)
								td Hits both default (3) and hard cap (20) → severely short or empty pages.
				ul
					li #[strong Known Result &amp; Pagination Limits:] Under-filled pages stop at #[code maxCandidateRefillPages] (default #[code 3], hard cap #[code 20]), returning #[strong short pages] with #[code rowCountMeta.refillCapped = true]. #[code rowCount] is an upper-bound approximation (#[code isRowCountApproximate = true], #[code rowCountMeta.accuracy = 'approximate']) until the candidate stream is exhausted. #[strong Deep-page jumps] are unavailable or approximate because verified match positions prior to unvisited pages are unknown. #[code fetchAll()] is bounded on #[code CTreeServerDataProvider]/#[code CAPITreeServerDataProvider] at #[code MAX_FETCH_ALL_CANDIDATE_PAGES = 100] server pages; on #[code CFlatServerDataProvider]/#[code CAPIFlatServerDataProvider], #[code fetchAll()] sends a single unpaginated #[code pageSize: 0] request where the backend should enforce row caps.
					li #[strong Parallel Refill (Latency vs. Work):] #[code candidateRefillConcurrency] (default #[code 2], hard cap #[code 10]) issues follow-up refill waves concurrently once #[code serverRowCount] is known, reducing wall-clock latency (fewer sequential round trips) — it does #[strong not] reduce the number of rows scanned, transferred, or decrypted.
					li #[strong Do:] Combine negated approximate clauses with a positive, server-evaluable #[code AND] clause (tenant ID, date range, status, or exact blind-index equality) so the server narrows the scan first; prefer server data providers backed by keyset (cursor) pagination in your API handler for large tables; keep a sensible #[code minSearchLength] (&ge; 3 post-normalization, consider 4–5 for noisy text); and keep #[code decryptOnSSR: false] (default) unless encrypted search during SSR is explicitly intended.
					li #[strong Don't:] Do not run standalone negated searches on very common terms across large tables; do not expect exact totals, exact deep-page jumps, or unbounded #[code fetchAll()]; and do not claim server-side exact negation on trigram or range-bucket columns.

	KTabItem(title="API Reference")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) rewriteEncryptedFilters Configuration
					pre.code-preview {{ apiInterfaceCode }}
</template>

<script lang="ts" setup>
import { ref, onMounted } from 'vue'
import type { IRewrittenEncryptedFilters } from '@katlux/providers'
import { useDemoCrypto } from '~/composables/useDemoCrypto'

const { createEphemeralKey } = useDemoCrypto()

const apiInterfaceCode = `interface IBlindIndexKeyring {
    activeKid: string
    keys: Record<string, {
        key: CryptoKey
        status: 'active' | 'search-only' | 'retired'
    }>
}

interface IEncryptedFilterRewriteOptions {
    /** Map of field names to blind-index configuration or keyring */
    blindIndexFields?: Record<string, {
        column?: string
        keyring: IBlindIndexKeyring
    }>
    /** Map of field names to trigram substring configuration or keyring */
    trigramFields?: Record<string, {
        column?: string
        keyring: IBlindIndexKeyring
    }>
    /** Map of field names to discrete range bucketing configuration (each field requires explicit sensitivity or rangeBucketPolicy.fieldPolicies) */
    rangeBuckets?: Record<string, TRangeBucketConfig>
    /** Schema/configuration-driven range bucket policy (requireClassification defaults to true) */
    rangeBucketPolicy?: IRangeBucketPolicyOverride
    /** Maximum candidate tokens permitted (defaults to 500) */
    maxCandidateTokens?: number
    /** Minimum post-normalization character length for trigram substring queries (default: 3; effective floor: 3) */
    minSearchLength?: number
    /** Expected persisted token scheme identifier (throws ERR_BIDX_SCHEME_MISSING if empty/null or ERR_BIDX_SCHEME_MISMATCH on drift) */
    expectedTokenScheme?: string | null
    /** Persisted token scheme tag read from storage (throws ERR_BIDX_SCHEME_MISSING, ERR_BIDX_SCHEME_UNKNOWN, or ERR_BIDX_SCHEME_MISMATCH) */
    persistedTokenScheme?: string | null
    /** Require an explicit top-level or per-field token scheme tag (fail closed with ERR_BIDX_SCHEME_MISSING) */
    requireTokenScheme?: boolean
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

// Lazily populated strictly in browser memory on mount via useDemoCrypto()
const hmacKeyring: Record<string, string> = {}

const allEncryptedRecords = ref<IEncryptedRecord[]>([])
const matchingRows = ref<IEncryptedRecord[]>([])
const generatedCandidateTokens = ref<ICandidateToken[]>([])
const rewrittenAst = ref<IRewrittenEncryptedFilters | IDataFilter | null>(null)

const hmacCryptoKeys: Record<string, CryptoKey> = {}

async function getOrCreateHmacKey(kid: string): Promise<CryptoKey> {
	if (!hmacKeyring[kid]) {
		hmacKeyring[kid] = createEphemeralKey()
	}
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
	if (!hmacKeyring.k2025) hmacKeyring.k2025 = createEphemeralKey()
	if (!hmacKeyring.k2026) hmacKeyring.k2026 = createEphemeralKey()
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
	const rawFilter: IDataFilter = {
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

.matrix-cards-grid {
	display: flex;
	flex-direction: column;
	gap: 1rem;
}

.matrix-card {
	padding: 1rem;
	border: 1px solid var(--border-color, #e5e7eb);
	border-radius: var(--border-radius-md, 8px);
	background: var(--surface-primary, #ffffff);

	.strategy-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 0.5rem;
		padding-bottom: 0.5rem;
		border-bottom: 1px solid var(--border-color, #f3f4f6);

		strong {
			font-size: 1rem;
			color: var(--text-color-primary, #111827);
		}
	}

	.entropy-badge {
		font-size: 0.75rem;
		font-weight: 600;
		padding: 2px 8px;
		border-radius: 9999px;
		background: rgba(59, 130, 246, 0.1);
		color: #2563eb;

		&.warning {
			background: rgba(245, 158, 11, 0.15);
			color: var(--k-color-warning, #d97706);
		}
	}

	p {
		margin: 0.35rem 0;
		font-size: 0.875rem;
		line-height: 1.4;
	}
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
