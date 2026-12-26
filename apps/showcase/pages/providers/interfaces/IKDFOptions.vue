<template lang="pug">
h1 IKDFOptions Interface
p.api-description Configuration options for Key Derivation Functions (#[strong PBKDF2] and #[strong HKDF]) across Katlux encryption providers and #[NuxtLink(to="/providers/classes/CKeyManager") CKeyManager].

p
	NuxtLink(to="/providers/classes/CKeyManager") 🧰 CKeyManager
	|  · 
	NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") 🔒 CWebCryptoEncryptionProvider
	|  · 
	NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") 📋 IProviderEncryptionOptions
	|  · 
	NuxtLink(to="/providers/encryption/wire-format") 🌐 Wire Format &amp; Interop Spec

KTabs
	KTabItem(title="Interface Definition" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) TypeScript Definition
					pre.code-preview.
						export interface IKDFOptions {
						    kdf: 'pbkdf2' | 'hkdf'
						    salt?: Uint8Array | string
						    iterations?: number
						    hash?: 'SHA-256' | 'SHA-512'
						    info?: string
						    keyLength?: 128 | 256
						    extractable?: boolean
						}
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import type { IKDFOptions } from '@katlux/providers'
						import { CKeyManager } from '@katlux/providers'

						// 1. PBKDF2 for human passphrases (Slow, memory-hardened against brute force)
						const pbkdf2Config: IKDFOptions = {
						    kdf: 'pbkdf2',
						    iterations: 600_000, // OWASP recommended default
						    hash: 'SHA-256',
						    keyLength: 256
						}
						const { key: pbkdf2Key, salt, iterations } = await CKeyManager.deriveKey('my-human-password', pbkdf2Config)

						// 2. HKDF for machine/database keys (Fast, high-entropy key expansion)
						const hkdfConfig: IKDFOptions = {
						    kdf: 'hkdf',
						    hash: 'SHA-256',
						    info: 'katlux-tenant-ledger-key',
						    keyLength: 256
						}
						const hkdfKey = await CKeyManager.deriveKey('high-entropy-db-uuid', hkdfConfig)

	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Properties
				table.api-table
					thead
						tr
							th Property
							th Type
							th Default
							th Description
					tbody
						tr
							td kdf
							td
								code 'pbkdf2' | 'hkdf'
							td Required
							td
								| Derivation strategy. Reserve #[code pbkdf2] for Key Encryption Keys (KEKs) derived from human passphrases (e.g. via #[code CKeyManager.deriveAuthAndEncryptionKeys]); use #[code hkdf] for high-entropy machine secrets. For row, field, and datatable record encryption, supply a raw 32-byte binary DEK (#[code Uint8Array]/#[code Buffer]) or unwrapped #[code CryptoKey] ADEK instead of direct passphrase PBKDF2 to avoid multi-session/serverless salt-budget limits (#[code DEFAULT_MAX_SALT_DERIVATIONS = 5] in #[code strict: true], #[code 20] in non-strict -> #[code ERR_KDF_SALT_LIMIT_EXCEEDED]).
						tr
							td salt
							td
								code Uint8Array | string
							td Random 16 bytes
							td
								| Cryptographic salt. If omitted during encryption, a secure random 16-byte salt is generated and included in the envelope.
								br
								strong ⚠️ Unpadded Base64 Salt Pitfall (#[code resolveSalt]): 
								| String inputs are only auto-decoded as Base64 when prefixed with #[code base64:] or ending in #[code =]. Unpadded 12-byte or 24-byte Base64 salts from external systems have no trailing #[code =] and will be treated as UTF-8 text unless passed as a #[code Uint8Array] or #[code 'base64:&lt;encoded&gt;'] string (see #[NuxtLink(to="/providers/encryption/wire-format") Wire Format &amp; Interop Spec]).
						tr
							td iterations
							td
								code number
							td 600,000
							td
								| Number of hash rounds (PBKDF2 only). Defaults to #[code 600,000] per OWASP guidelines for browser E2EE and standard servers, and the resolved count is returned alongside #[code salt] by #[code CKeyManager.deriveKey] and #[code CKeyManager.deriveAuthAndEncryptionKeys].
								br
								strong 💡 Edge / Serverless Recommendation (No Hardcoded Limit): 
								| No edge iteration limit is hardcoded in #[code @katlux/providers] (validated within #[code [1,000, maxAllowedIterations]]). When targeting constrained edge runtimes such as Cloudflare Workers (#[code workerd], which caps WebCrypto PBKDF2 at #[code 100,000]), we recommend #[code iterations: 100_000] (or #[code kdf: 'hkdf'] / raw 32-byte keys for high-entropy secrets) unless your server or serverless environment supports higher counts.
						tr
							td hash
							td
								code 'SHA-256' | 'SHA-512'
							td 'SHA-256'
							td Underlying cryptographic hash algorithm.
						tr
							td info
							td
								code string
							td 'katlux-derived-aes-key'
							td Application-specific context info label (HKDF only).
						tr
							td keyLength
							td
								code 128 | 256
							td 256
							td Length of the derived symmetric AES key in bits.
						tr
							td extractable
							td
								code boolean
							td true
							td Whether the resulting CryptoKey can be exported or wrapped with another key.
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
