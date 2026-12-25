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
						td Long, high-entropy textual strings requiring substring queries: #[code full_name], #[code address_line], #[code company_name]
						td High to Medium
						td Substring / Contains search via GIN inverted index (#[code @&gt;] array containment) on #[code *_trigrams]
						td Leaks approximate string length and character co-occurrence patterns.
						td #[strong Use with caution on high-entropy text]. Enforce 3+ character minimum query length in client UI. Do not apply to small discrete enum sets.
					tr
						td
							strong Shadow Bucketing / Range Tokens
						td Numeric ranges, dates, monetary amounts, age groups, salaries (#[code salary_bucket], #[code created_date_bucket], #[code credit_score_range])
						td Low to Medium
						td Range queries (#[code &gt;], #[code &lt;], #[code &gt;=], #[code &lt;=], #[code BETWEEN]) on discretized bucket values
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
</template>

