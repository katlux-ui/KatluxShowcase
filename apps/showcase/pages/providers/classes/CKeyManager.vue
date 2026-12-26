<template lang="pug">
h1 CKeyManager Class
p.api-description Static cryptographic key lifecycle management utility for Katlux applications. Provides key generation, JWK import/export, key wrapping (AES-KW and RSA-OAEP), and Key Derivation Functions (PBKDF2 and HKDF) using native browser and Node.js Web Crypto APIs.

p
	NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") 🔒 CWebCryptoEncryptionProvider
	|  · 
	NuxtLink(to="/providers/classes/CECDHEncryptionProvider") 🔐 CECDHEncryptionProvider
	|  · 
	NuxtLink(to="/providers/classes/CRSAEncryptionProvider") 🔐 CRSAEncryptionProvider
	|  · 
	NuxtLink(to="/providers/interfaces/IKeyPair") 🔑 IKeyPair
	|  · 
	NuxtLink(to="/providers/interfaces/IKDFOptions") ⚙️ IKDFOptions

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Key Lifecycle &amp; Derivation
					p
						| Generate, export, wrap, and derive keys without requiring external libraries or WASM dependencies:
					pre.code-preview.
						import { CKeyManager } from '@katlux/providers'

						// 1. Generate and export AES key
						// Security note: exportAESKey exports raw key bytes (plaintext). Never expose raw keys in client code; use wrapKey before transit.
						const aesKey = await CKeyManager.generateAESKey(256, 'AES-GCM')
						const base64Key = await CKeyManager.exportAESKey(aesKey)

						// 2. Derive key from human passphrase using PBKDF2 (600,000 rounds default)
						const { key, salt, iterations } = await CKeyManager.deriveKey('user-passphrase', {
						    kdf: 'pbkdf2',
						    iterations: 600_000,
						    hash: 'SHA-256'
						})
						// Persist `salt` and `iterations` together for deterministic re-derivation

						// 3. Wrap an Account Symmetric Key with AES-KW
						const kek = await CKeyManager.generateAESKey(256, 'AES-KW')
						const wrapped = await CKeyManager.wrapKey(aesKey, kek)
						const unwrapped = await CKeyManager.unwrapKey(wrapped, kek)
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import { CKeyManager } from '@katlux/providers'

						// ── 1. Asymmetric Key Pair Generation ────────────────────
						const rsaPair = await CKeyManager.generateRSAKeyPair(4096)
						const ecdhPair = await CKeyManager.generateECDHKeyPair('P-256', true)

						// ── 2. JWK Export & Import ───────────────────────────────
						const pubJwk = await CKeyManager.exportPublicKey(ecdhPair.publicKey)
						const privJwk = await CKeyManager.exportPrivateKey(ecdhPair.privateKey)

						const importedPub = await CKeyManager.importPublicKey(pubJwk)
						const importedPriv = await CKeyManager.importPrivateKey(privJwk)

						// ── 3. High-Throughput HKDF Key Expansion ────────────────
						// In production, pass high-entropy IKM from environment / KMS
						const { key: hkdfKey, salt: hkdfSalt } = await CKeyManager.deriveKey(
						    process.env.KATLUX_MASTER_IKM!,
						    {
						        kdf: 'hkdf',
						        hash: 'SHA-256',
						        info: 'katlux-subsystem-audit-key'
						    }
						)

						// ── 4. Binary Helpers ────────────────────────────────────
						const randomBytes = CKeyManager.randomBytes(32)
						const b64 = CKeyManager.toBase64(randomBytes)
						const restoredBytes = CKeyManager.fromBase64(b64)

	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Symmetric Key Methods
				table.api-table
					thead
						tr
							th Method
							th Signature
							th Description
					tbody
						tr
							td generateAESKey
							td
								code generateAESKey(length?: 128 | 256, algorithm?: 'AES-GCM' | 'AES-CBC' | 'AES-KW', extractable?: boolean): Promise&lt;CryptoKey&gt;
							td Generates an AES CryptoKey for encryption or key wrapping.
						tr
							td generateAccountDataKey
							td
								code generateAccountDataKey(length?: 128 | 192 | 256, extractable?: boolean): Promise&lt;CryptoKey&gt;
							td Generates a 128-, 192-, or 256-bit (default 256-bit) AES-GCM Account Data Encryption Key (ADEK) for multi-user tenant storage. Defaults to non-extractable (extractable: false) for defense against exfiltration.
						tr
							td exportAESKey
							td
								code exportAESKey(key: CryptoKey): Promise&lt;string&gt;
							td Exports an AES key as a raw base64 string.
						tr
							td importAESKey
							td
								code importAESKey(base64: string, algorithm?: 'AES-GCM' | 'AES-CBC' | 'AES-KW'): Promise&lt;CryptoKey&gt;
							td Imports an AES CryptoKey from a raw base64 string.

			KPanel
				template(#header) Asymmetric Key Methods
				table.api-table
					thead
						tr
							th Method
							th Signature
							th Description
					tbody
						tr
							td generateRSAKeyPair
							td
								code generateRSAKeyPair(bits?: 2048 | 4096, hash?: 'SHA-256' | 'SHA-512', extractable?: boolean): Promise&lt;IKeyPair&gt;
							td Generates an RSA-OAEP public/private key pair (defaults to non-extractable private key).
						tr
							td generateECDHKeyPair
							td
								code generateECDHKeyPair(curve?: 'P-256' | 'P-384' | 'P-521', extractable?: boolean): Promise&lt;IKeyPair&gt;
							td Generates an ECDH public/private key pair (defaults to non-extractable private key).
						tr
							td exportPublicKey / exportPrivateKey
							td
								code exportPublicKey(key: CryptoKey): Promise&lt;JsonWebKey&gt;
							td Exports public or private keys as standard JSON Web Keys (JWK).
						tr
							td importPublicKey / importPrivateKey
							td
								code importPublicKey(jwk: JsonWebKey): Promise&lt;CryptoKey&gt;
							td Imports keys from JWK format with proper Web Crypto usages.

			KPanel
				template(#header) Key Wrapping &amp; Derivation
				table.api-table
					thead
						tr
							th Method
							th Signature
							th Description
					tbody
						tr
							td wrapKey
							td
								code wrapKey(keyToWrap: CryptoKey, wrappingKey: CryptoKey): Promise&lt;string&gt;
							td Wraps a target key with AES-KW or RSA-OAEP and returns base64 string.
						tr
							td unwrapKey
							td
								code unwrapKey(wrappedBase64: string, unwrappingKey: CryptoKey): Promise&lt;CryptoKey&gt;
							td Unwraps a base64 string back into an active CryptoKey.
						tr
							td wrapAccountKeyForUser
							td
								code wrapAccountKeyForUser(accountKey: CryptoKey, userPublicKey: CryptoKey): Promise&lt;string&gt;
							td Wraps an Account Data Encryption Key (ADEK) using the recipient user's RSA-OAEP public key.
						tr
							td unwrapAccountKeyForUser
							td
								code unwrapAccountKeyForUser(wrappedKeyBase64: string, userPrivateKey: CryptoKey, algorithm?: RsaHashedImportParams | AlgorithmIdentifier, extractable?: boolean): Promise&lt;CryptoKey&gt;
							td Unwraps an ADEK using a user's private key. Yields a non-extractable (extractable: false default) AES-GCM CryptoKey.
						tr
							td rewrapAccountKeyForUser
							td
								code rewrapAccountKeyForUser(wrappedKeyBase64: string, myPrivateKey: CryptoKey, recipientPublicKey: CryptoKey): Promise&lt;string&gt;
							td Atomically decrypts and re-wraps an Account Data Encryption Key (ADEK) for a new user without ever exposing the raw extractable symmetric key to caller application memory. Guarantees memory zeroization via #[code finally].
						tr
							td resolveSalt
							td
								code resolveSalt(salt?: Uint8Array | ArrayBuffer | string): Uint8Array
							td
								| Resolves a binary or string salt into a #[code Uint8Array]. String inputs are only auto-decoded as Base64 if prefixed with #[code base64:] or ending in #[code =].
								br
								strong ⚠️ Unpadded 12-Byte / 24-Byte Base64 Salts: 
								| Pass binary salts as #[code Uint8Array] or #[code 'base64:&lt;encoded&gt;'] so unpadded 12-byte / 24-byte Base64 strings from external systems are never silently encoded as UTF-8 text (see #[NuxtLink(to="/providers/encryption/wire-format") Wire Format &amp; Interop Spec]).
						tr
							td deriveKey
							td
								code deriveKey(passphrase: string | Uint8Array | ArrayBuffer, options: IKDFOptions): Promise&lt;IDerivedKeyResult&gt;
							td Derives an AES-GCM key from a passphrase using PBKDF2 or HKDF. Returns #[code { key, salt, iterations }] for #[code kdf: 'pbkdf2'] (or #[code { key, salt }] for #[code kdf: 'hkdf']) so callers can persist #[code salt] and #[code iterations] together.
						tr
							td deriveKeyFromSecret
							td
								code deriveKeyFromSecret(secretKey: CryptoKey, options?: Omit&lt;IKDFOptions, 'kdf'&gt;): Promise&lt;CryptoKey&gt;
							td Derives an AES-GCM key from high-entropy secrets (e.g. ECDH shared secret) using HKDF.
						tr
							td deriveAuthAndEncryptionKeys
							td
								code deriveAuthAndEncryptionKeys(password: string, salt?: Uint8Array | string, options?: IDeriveAuthAndEncryptionOptions): Promise&lt;IDomainDerivedKeys&gt;
							td Two-stage domain-separated key derivation pipeline. PBKDF2 stretches password, then HKDF-Expand produces two mathematically isolated keys (#[code authKey] for authentication challenges and #[code encryptionKey] for AES-GCM data encryption) alongside #[code salt] and the resolved #[code iterations] count.
						tr
							td deriveBlindIndexHmacKey
							td
								code deriveBlindIndexHmacKey(keyMaterial: TKeyProvider | CryptoKey, options?: { kdfIterations?: number }): Promise&lt;CryptoKey&gt;
							td
								| Derives a domain-separated HMAC-SHA256 key for #[code CSearchIndex] blind indexing via PBKDF2 (default #[code 600,000] iterations) + HKDF.
								br
								strong 💡 Edge / Serverless Recommendation (No Hardcoded Limit): 
								| #[code @katlux/providers] does not hardcode an edge limit, so servers and serverless runtimes with higher CPU/crypto budgets can use #[code 600,000]+ iterations. For constrained edge runtimes (such as Cloudflare Workers, which caps WebCrypto PBKDF2 at #[code 100,000]), we recommend passing #[code { kdfIterations: 100_000 }] or a pre-imported #[code CryptoKey].

			KPanel
				template(#header) Digital Signatures &amp; Access Grants
				table.api-table
					thead
						tr
							th Method
							th Signature
							th Description
					tbody
						tr
							td generateSigningKeyPair
							td
								code generateSigningKeyPair(curve?: 'P-256' | 'P-384' | 'P-521', extractable?: boolean): Promise&lt;IKeyPair&gt;
							td Generates an ECDSA keypair for digital signing and verification.
						tr
							td getKeyFingerprint
							td
								code getKeyFingerprint(publicKey: CryptoKey): Promise&lt;string&gt;
							td Produces a deterministic SHA-256 fingerprint for a public key formatted as #[code SHA256:&lt;base64url&gt;].
						tr
							td canonicalizeJson
							td
								code canonicalizeJson(value: unknown): string
							td Serializes JavaScript objects to a deterministic canonical JSON string conforming to RFC 8785 (JSON Canonicalization Scheme / JCS).
						tr
							td sign
							td
								code sign(data: string | Uint8Array | Record&lt;string, unknown&gt;, privateKey: CryptoKey): Promise&lt;string&gt;
							td Signs arbitrary data or JSON objects using ECDSA P-256. Automatically canonicalizes objects using RFC 8785 JCS before signing.
						tr
							td verify
							td
								code verify(data: string | Uint8Array | Record&lt;string, unknown&gt;, signatureBase64: string, publicKey: CryptoKey): Promise&lt;boolean&gt;
							td Verifies an ECDSA P-256 digital signature against arbitrary data or canonicalized JSON object.
						tr
							td signGrant
							td
								code signGrant(grant: IAccessGrant, granterPrivateKey: CryptoKey, granterPublicKey?: CryptoKey): Promise&lt;ISignedGrant&gt;
							td Signs a structured access grant, embedding the digital signature and granter public key fingerprint.
						tr
							td verifyGrant
							td
								code verifyGrant(signedGrant: ISignedGrant, granterPublicKey: CryptoKey, options?: IVerifyGrantOptions): Promise&lt;boolean&gt;
							td Verifies authenticity, integrity, and granter key fingerprint of an access grant, defeating key-substitution attacks.

			KPanel
				template(#header) Blind Indexing &amp; Search Tokens
				table.api-table
					thead
						tr
							th Method
							th Signature
							th Description
					tbody
						tr
							td computeBlindIndex
							td
								code computeBlindIndex(value: unknown, hmacKey: CryptoKey, options?: IBlindIndexOptions): Promise&lt;string&gt;
							td Computes a deterministic, UTF-8 byte-length-prefixed (#[code 'lp1']), domain-separated HMAC-SHA256 blind index token (#[code `${bytes(kid)}:${kid}|${bytes(field)}:${field}|${bytes(type)}:${type}|${bytes(val)}:${val}`]). Rejects unsupported or legacy unframed protocols with #[code ERR_BIDX_UNSUPPORTED_FRAMING]. For cross-language writers, use raw 32-byte binary HMAC keys (see #[NuxtLink(to="/providers/encryption/wire-format") Wire Format &amp; Interop Spec]).
						tr
							td computeWriteBlindIndex
							td
								code computeWriteBlindIndex(value: unknown, keyring: IBlindIndexKeyring, options?: IBlindIndexOptions): Promise&lt;string&gt;
							td Computes a write-time blind index token using exclusively the keyring's active key.
						tr
							td computeMultiBlindIndex
							td
								code computeMultiBlindIndex(value: unknown, keyring: IBlindIndexKeyring, options?: IBlindIndexOptions): Promise&lt;string[]&gt;
							td Computes de-duplicated candidate query tokens across #[code active] and #[code search-only] keyring entries.
						tr
							td computeBlindIndexSchemeId
							td
								code computeBlindIndexSchemeId(options?: IBlindIndexSchemeOptions): string
							td Computes a canonical scheme identifier covering #[code 'lp1'] framing, domain scope, and normalization options. Rejects unsupported framing with #[code ERR_BIDX_UNSUPPORTED_FRAMING].
						tr
							td assertSupportedBlindIndexFraming
							td
								code assertSupportedBlindIndexFraming(framing: unknown): void
							td Validates that blind-index framing is #[code undefined] or #[code 'lp1'], throwing #[code ERR_BIDX_UNSUPPORTED_FRAMING] otherwise.
						tr
							td parseBlindIndexSchemeId
							td
								code parseBlindIndexSchemeId(schemeId: unknown): IParsedBlindIndexScheme | null
							td Parses a canonical #[code computeBlindIndexSchemeId] string into framing, scope, locale, ASCII folding, and normalizer components (returns #[code null] when malformed).
						tr
							td assertValidBlindIndexSchemeId
							td
								code assertValidBlindIndexSchemeId(schemeId: unknown, expectedSchemeId?: string, context?: IAssertBlindIndexSchemeOptions): IParsedBlindIndexScheme
							td Verifies a persisted blind-index scheme tag at query time, failing closed with coded errors (#[code ERR_BIDX_SCHEME_MISSING], #[code ERR_BIDX_SCHEME_UNKNOWN], #[code ERR_BIDX_SCHEME_MISMATCH]) pointing to #[code reencryptDataset].
						tr
							td verifyRowBlindIndexScheme
							td
								code verifyRowBlindIndexScheme(row: unknown, field: string, options?: IVerifyRowBlindIndexSchemeOptions): void
							td Validates a persisted row's #[code *_bidx_scheme] / #[code *_trigrams_scheme] columns and inline version tags at query time, throwing coded errors pointing to #[code reencryptDataset] instead of returning silent empty results.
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
