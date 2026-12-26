<template lang="pug">
h1 Cross-Language Wire-Format &amp; Interoperability Specification
p.api-description Canonical wire-format specification for integrating Katlux encryption with external non-JavaScript microservices, backend workers (Python, Go, Rust, Java, .NET), and SQL/ETL pipelines.

p
	NuxtLink(to="/providers/request/encryption") 📖 Encryption &amp; SSR Security Guide
	|  · 
	NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") 🔒 CWebCryptoEncryptionProvider
	|  · 
	NuxtLink(to="/providers/encryption/blind-index-search") 🔍 Multi-KID Blind Index Search
	|  · 
	NuxtLink(to="/providers/encryption/migration") 🚀 Re-encryption Migration
	|  · 
	NuxtLink(to="/providers/classes/CKeyManager") 🔑 CKeyManager

KTabs
	KTabItem(title="Envelope & Plaintext Framing" :isOpen="true")
		KGrid(direction="column" gap="1.5rem")
			KPanel
				template(#header) 1. JSON-Encoded UTF-8 Plaintext Serialization
				p
					| Katlux does #[strong not] encrypt raw unquoted UTF-8 strings. Before sealing with AES-GCM,
					| #[code serializePlaintextToBytes(value)] runs #[code JSON.stringify(value)] and encodes the resulting JSON string as UTF-8 bytes.
					| On decryption, #[code parseDecryptedJsonSafely] decodes UTF-8, zeroes the plaintext buffer in #[code finally], and calls #[code JSON.parse()].
				.warning-callout
					strong ⚠️ External Writer Pitfall (#[code Malformed JSON payload]): 
					| If a Python, Go, or Rust service encrypts raw UTF-8 bytes #[code "alice"] instead of JSON-encoded #[code "\"alice\""],
					| AES-GCM tag verification will succeed but Katlux decryption will throw #[code SyntaxError: Decryption failed: Malformed JSON payload.]
				table.api-table
					thead
						tr
							th JavaScript Value
							th Plaintext Bytes Sealed (UTF-8)
							th Decrypted Result in Katlux
					tbody
						tr
							td: code 'alice'
							td: code '"alice"' (7 bytes, includes JSON quotes)
							td: code 'alice' (string)
						tr
							td: code 42
							td: code '42' (2 bytes)
							td: code 42 (number)
						tr
							td: code true
							td: code 'true' (4 bytes)
							td: code true (boolean)
						tr
							td: code { email: 'a@b.io' }
							td: code '{"email":"a@b.io"}'
							td: code { email: 'a@b.io' } (object)

			KPanel
				template(#header) 2. AES-256-GCM Ciphertext, Tag &amp; IV Binary Layout
				table.api-table
					thead
						tr
							th Envelope Field
							th Binary / Encoding Contract
							th Validation Rule
					tbody
						tr
							td: code __encrypted
							td Boolean literal #[code true]
							td Required discriminator for #[code isEncrypted()] and idempotent encryption.
						tr
							td: code alg
							td #[code 'AES-GCM'] (standard symmetric AEAD)
							td Validated against #[code allowedAlgorithms] when configured.
						tr
							td: code iv
							td Standard Base64 of #[strong exactly 12 random bytes] (96-bit nonce)
							td Rejects missing or non-12-byte IVs via #[code decodeAndValidateAesGcmIv].
						tr
							td: code ciphertext
							td
								| Standard Base64 of #[code rawCiphertext || 16-byte GCM auth tag] (WebCrypto layout).
								br
								| Alternatively, external writers (e.g. Node #[code crypto], Java, Go, OpenSSL) may place raw ciphertext in #[code ciphertext] and the 16-byte tag in a detached Base64 #[code tag] field.
							td #[code combineCiphertextAndTag] concatenates detached #[code tag] when present and strictly rejects tags shorter or longer than 16 bytes (128 bits).
						tr
							td: code aad / aadScheme
							td #[code aad: true] and #[code aadScheme: 'canonical-field-v1' | 'request-context-v1' | 'explicit']
							td Marks bound AEAD Additional Authenticated Data. Envelopes with #[code aad: true] fail closed if the reader cannot reconstruct matching AAD bytes.

			KPanel
				template(#header) 3. Streaming Wire Format Boundary (#[code KTLXSTRM\x03])
				p
					| #[code CWebCryptoStreamCipher] (#[code createEncryptionStream], #[code encryptBlob]) uses a Katlux-specific chunked AEAD binary framing protocol starting with the 8-byte ASCII magic #[code KTLXSTRM] followed by version byte #[code 0x03].
				.info-callout
					strong ℹ️ Interoperability Boundary: 
					| #[code KTLXSTRM\x03] is #[strong not] wire-compatible with Tink STREAM, #[code age], or libsodium secretstream.
					| For cross-language exchange, use standard JSON #[code IEncryptedPayload] envelopes for structured records/fields, or implement the exact #[code KTLXSTRM\x03] header (magic, version, algorithm, chunk size, per-stream wrapped DEK, authenticated header AAD) and deterministic 96-bit chunk nonces with 16-byte GCM tags.

	KTabItem(title="Canonical Field AAD & DB Pitfall")
		KGrid(direction="column" gap="1.5rem")
			KPanel
				template(#header) Exact #[code canonical-field-v1] AAD Grammar
				p
					| Field-level encryption (#[code encrypt(record, { fields })], #[code encryptField], and data providers) binds deterministic AEAD Additional Authenticated Data (#[code aadScheme: 'canonical-field-v1']) UTF-8 encoded from:
				pre.code-preview.
					aad:&lt;escapedBase&gt;[|opt:&lt;escapedExplicitAad&gt;][|record:&lt;escapedRecId&gt;][|ctx:&lt;sortedFields&gt;]|field:&lt;escapedFieldName&gt;
				ul.spec-list
					li #[strong Percent-Escaping (#[code escapeAadComponent])]: All five structural delimiters are percent-escaped before concatenation: #[code %] → #[code %25], #[code |] → #[code %7C], #[code :] → #[code %3A], #[code =] → #[code %3D], #[code ,] → #[code %2C].
					li #[strong Record ID Extraction]: Uses explicit #[code recordId] / #[code getRowId(row)], otherwise checks #[code id], #[code _id], #[code uuid], #[code key] in order. If missing, #[code null], #[code undefined], or #[code ''], the #[code |record:...] segment is omitted completely.
					li #[strong Context Fields (#[code aadFields])]: Field names are sorted lexicographically (#[code [...aadFields].sort()]), formatted as #[code escapedField=typedValue], and joined with #[code ,].
					li #[strong Transport Decoupling]: Persisted field AAD sets #[code bindRequestContextAad: false], so HTTP method/URL context is never appended and records written over #[code POST]/#[code PUT] decrypt cleanly on #[code GET].

				table.api-table
					thead
						tr
							th JavaScript Type
							th Canonical #[code ctx:] Serialization
							th Example
					tbody
						tr
							td: code string
							td: code s:&lt;escaped&gt;
							td: code tenant=s:acme%7Ceu
						tr
							td: code number
							td: code n:&lt;escaped&gt; (#[code -0] → #[code n:-0])
							td: code version=n:3
						tr
							td: code boolean
							td: code b:true | b:false
							td: code active=b:true
						tr
							td: code null
							td: code null:
							td: code deletedAt=null:
						tr
							td: code undefined
							td: code u:
							td: code optionalTag=u:
						tr
							td: code bigint
							td: code bi:&lt;escaped&gt;
							td: code seq=bi:9007199254740993
						tr
							td: code object / array
							td: code o:&lt;escaped(canonicalizeJson(val))&gt; (RFC 8785 JCS)
							td: code meta=o:{"a"%3A1%2C"b"%3A2}

			KPanel
				template(#header) ⚠️ Relational Database Auto-Increment Primary-Key #[code INSERT] Pitfall
				.danger-callout
					strong 🚨 Pre-Insert vs. Post-Insert AAD Mismatch (GCM Authentication Failure):
					p
						| If a client encrypts a new record #[strong before] a relational database assigns an auto-increment primary key (#[code SERIAL] / #[code AUTO_INCREMENT] / #[code IDENTITY]),
						| the record has no #[code id] during #[code INSERT], so Katlux binds:
					pre.code-preview aad:|field:email
					p
						| When the database inserts the row, assigns #[code id: 42], and returns #[code { id: 42, email: { __encrypted: true, ... } }] on subsequent #[code SELECT] / #[code GET],
						| Katlux reconstructs:
					pre.code-preview aad:|record:42|field:email
					p
						| Because the AAD bytes differ, AES-256-GCM authentication #[strong fails] and decryption is rejected!
				p
					strong ✅ Recommended Architecture: 
					| Always generate an #[strong immutable client-side primary key] (such as #[code crypto.randomUUID()] UUIDv4 or time-ordered UUIDv7) #[strong before] encrypting record fields so the bound #[code record:&lt;id&gt;] is identical at write time and every future read.
					| If a legacy schema requires a database-assigned integer PK, either bind an immutable client-generated correlation field (e.g. #[code uuid]) via #[code getRowId] or encrypt on the server after the primary key is allocated inside the transaction.

	KTabItem(title="Salt Encoding Rules (resolveSalt)")
		KGrid(direction="column" gap="1.5rem")
			KPanel
				template(#header) How #[code CKeyManager.resolveSalt] Decodes String vs. Binary Inputs
				p
					| When deriving keys with PBKDF2 or HKDF (#[code CKeyManager.deriveKey], #[code deriveAuthAndEncryptionKeys], or provider #[code kdfSalt]),
					| #[code resolveSalt(salt)] accepts #[code Uint8Array], #[code ArrayBuffer], or #[code string]:
				ul.spec-list
					li #[code Uint8Array] / #[code ArrayBuffer]: Used verbatim as raw binary bytes (non-empty).
					li #[code string] prefixed with #[code base64:]: Always Base64-decoded (prefix stripped) regardless of padding.
					li #[code string] ending in #[code =] matching #[code /^[A-Za-z0-9+/]+={1,2}$/]: Auto-decoded as standard padded Base64 (e.g., 16-byte salts have 22 Base64 chars + #[code ==]).
					li #[strong Any other string]: Encoded as #[strong UTF-8 text bytes] via #[code TextEncoder].
				.warning-callout
					strong ⚠️ Unpadded 12-Byte and 24-Byte Base64 Salt Pitfall: 
					| Binary salts whose byte length is a multiple of 3 — most commonly #[strong 12-byte] (16 Base64 chars) or #[strong 24-byte] (32 Base64 chars) salts emitted by external Go, Python, Rust, or Java services — have #[strong no trailing #[code =] padding] in standard Base64.
					| Passing them as a bare string (e.g. #[code kdfSalt: 'YWJjZGVmZ2hpamts']) causes #[code resolveSalt] to treat the string as 16 UTF-8 ASCII characters instead of 12 binary bytes, silently deriving a completely different key!
				pre.code-preview.
					// ❌ WRONG: 12-byte and 24-byte Base64 strings have no trailing '=' -> treated as UTF-8 text!
					await CKeyManager.deriveKey(passphrase, { kdf: 'pbkdf2', salt: 'YWJjZGVmZ2hpamts' })

					// ✅ CORRECT Option 1: Pass explicit Uint8Array / Buffer binary bytes
					await CKeyManager.deriveKey(passphrase, {
					  kdf: 'pbkdf2',
					  salt: CKeyManager.fromBase64('YWJjZGVmZ2hpamts')
					})

					// ✅ CORRECT Option 2: Prefix string salts with 'base64:'
					await CKeyManager.deriveKey(passphrase, {
					  kdf: 'pbkdf2',
					  salt: 'base64:YWJjZGVmZ2hpamts'
					})

	KTabItem(title="lp1 Blind Index & Trigram Interop")
		KGrid(direction="column" gap="1.5rem")
			KPanel
				template(#header) External Write &amp; Query Recipe for #[code lp1] Blind Indexes
				p
					| External ETL pipelines, Python/Go/Rust workers, or backend microservices populating #[code *_bidx] or #[code *_trigrams] columns must reproduce three exact steps:
				ol.spec-list
					li
						strong Normalization (#[code normalizeFilterValue]): 
						| Convert to string, apply Unicode #[code NFKC], #[code trim()], then apply case conversion (#[code asciiFold], or #[code toLocaleLowerCase(locale)], or default #[code toLowerCase()]).
						| Finally strip stray combining dot above (#[code U+0307]) and fold Greek final sigma (#[code U+03C2] → #[code U+03C3]), plus any shared custom #[code normalizer].
					li
						strong UTF-8 Byte-Length #[code lp1] Framing: 
						| Sign the exact framed string using #[strong UTF-8 byte lengths] (not UTF-16 code-unit lengths):
						pre.code-preview "${byteLen(kid)}:${kid}|${byteLen(field)}:${field}|${byteLen(type)}:${type}|${byteLen(val)}:${normalizedVal}"
						| Where #[code type] is #[code 'eq'] for exact blind indexes or #[code 'tri'] for 3-character sliding-window trigrams (deduplicated; strings with length ≤ 3 emit #[code [normalized]]).
						| In #[code IBlindIndexKeyring], #[code CSearchIndex], and #[code rewriteEncryptedFilters], #[code kid] is empty (#[code 0:]) because each keyring #[code kid] already maps to a distinct HMAC key.
					li
						strong Output Formatting: 
						| Compute #[code HMAC-SHA256] and encode as 64-character lowercase hex (or #[code `${tag}:${hex}`] when #[code versionTag] is enabled).

			KPanel
				template(#header) HMAC Key Convention: Raw 32-Byte Binary vs. String Passphrase Derivation
				.info-callout
					strong 💡 Strongly Recommended for Cross-Language Services: 
					| Provision #[code hmacKey] as a #[strong raw 32-byte cryptographically random binary key] (#[code Uint8Array] / #[code Buffer]).
					| Katlux imports binary #[code hmacKey] material directly as a raw HMAC-SHA256 key, so Python/Go/Rust/Java services can pass the exact same 32 bytes straight to their native HMAC-SHA256 primitive with zero KDF divergence.
				p
					| If a string #[code hmacKey] is used instead, Katlux never uses the raw UTF-8 string directly as an HMAC key. External services must replicate the exact two-stage derivation in #[code deriveBlindIndexHmacKey]:
				ol.spec-list
					li #[strong Stage 1 (PBKDF2-HMAC-SHA256)]: Password = UTF-8 bytes of string #[code hmacKey], Salt = UTF-8 #[code 'katlux-blind-index-salt-v1'], Iterations = #[code kdfIterations] (default #[code 600,000]), Output = 256 bits (#[code masterBits]).
					li #[strong Stage 2 (HKDF-SHA256)]: IKM = #[code masterBits], Salt = UTF-8 #[code 'katlux-blind-index-salt-v1'], Info = UTF-8 #[code 'katlux-blind-index'], Output = 256-bit HMAC-SHA256 key.

			KPanel
				template(#header) Python Reference Implementation (AES-256-GCM + #[code canonical-field-v1] + #[code lp1])
				CodeBlock(lang="python")
					pre(v-pre).
						import base64, hashlib, hmac, json, os, unicodedata
						from cryptography.hazmat.primitives.ciphers.aead import AESGCM

						def escape_aad(val: str) -> str:
						    for ch, rep in (('%', '%25'), ('|', '%7C'), (':', '%3A'), ('=', '%3D'), (',', '%2C')):
						        val = val.replace(ch, rep)
						    return val

						def encrypt_katlux_field(value, dek_32b: bytes, record_id: str, field: str, base_aad: str = '', kid: str = 'v1'):
						    # 1. JSON-encode plaintext before UTF-8 sealing (matches serializePlaintextToBytes)
						    plaintext = json.dumps(value, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
						    iv = os.urandom(12)
						    aad = f"aad:{escape_aad(base_aad)}|record:{escape_aad(record_id)}|field:{escape_aad(field)}".encode('utf-8')
						    # AESGCM.encrypt returns ciphertext || 16-byte GCM tag (matches WebCrypto layout)
						    ct_with_tag = AESGCM(dek_32b).encrypt(iv, plaintext, aad)
						    return {
						        "__encrypted": True,
						        "alg": "AES-GCM",
						        "kid": kid,
						        "iv": base64.b64encode(iv).decode('ascii'),
						        "ciphertext": base64.b64encode(ct_with_tag).decode('ascii'),
						        "aad": True,
						        "aadScheme": "canonical-field-v1",
						    }

						def compute_lp1_blind_index(value: str, hmac_key_32b: bytes, field: str, token_type: str = 'eq', kid: str = '') -> str:
						    norm = unicodedata.normalize('NFKC', value).strip().lower().replace('\u0307', '').replace('\u03c2', '\u03c3')
						    def frame(part: str) -> str:
						        return f"{len(part.encode('utf-8'))}:{part}"
						    msg = f"{frame(kid)}|{frame(field)}|{frame(token_type)}|{frame(norm)}".encode('utf-8')
						    return hmac.new(hmac_key_32b, msg, hashlib.sha256).hexdigest()
</template>

<script lang="ts" setup>
	definePageMeta({})
</script>

<style lang="scss" scoped>
.api-description {
	margin-bottom: 1rem;
	color: var(--text-color-secondary);
}

.code-preview {
	background: var(--bg-surface-secondary, rgba(0, 0, 0, 0.05));
	border: 1px solid var(--border-color, rgba(255, 255, 255, 0.1));
	border-radius: var(--border-radius-md, 6px);
	padding: 0.75rem 1rem;
	font-family: monospace;
	font-size: 0.85rem;
	overflow-x: auto;
	margin: 0.5rem 0;
}

.spec-list {
	margin: 0.5rem 0 1rem;
	padding-left: 1.25rem;
	display: flex;
	flex-direction: column;
	gap: 0.5rem;
}

.warning-callout,
.danger-callout,
.info-callout {
	padding: 0.85rem 1rem;
	border-radius: var(--border-radius-md, 6px);
	margin: 0.75rem 0;
	line-height: 1.5;
}

.warning-callout {
	background: rgba(217, 119, 6, 0.1);
	border-left: 4px solid var(--color-warning, #d97706);
}

.danger-callout {
	background: rgba(220, 38, 38, 0.1);
	border-left: 4px solid var(--color-danger, #dc2626);
}

.info-callout {
	background: rgba(37, 99, 235, 0.1);
	border-left: 4px solid var(--primary-500, #2563eb);
}
</style>
