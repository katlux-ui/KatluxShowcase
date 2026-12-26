<template lang="pug">
h1 CWebCryptoEncryptionProvider Class
p.api-description The built-in, production-ready encryption provider for Katlux applications. Extends #[NuxtLink(to="/providers/classes/AEncryptionProvider") AEncryptionProvider] and uses the native #[strong Web Crypto API] (#[code crypto.subtle]) to deliver hardware-accelerated AES-256-GCM encryption with zero external npm dependencies.

p
	NuxtLink(to="/providers/classes/AEncryptionProvider") 🏛️ AEncryptionProvider (Base Class)
	|  · 
	NuxtLink(to="/providers/interfaces/IEncryptionProvider") 🔌 IEncryptionProvider Interface
	|  · 
	NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") 📋 IProviderEncryptionOptions
	|  · 
	NuxtLink(to="/providers/request/encryption") 📖 Encryption &amp; SSR Security Guide
	|  · 
	NuxtLink(to="/providers/encryption/wire-format") 🌐 Wire Format &amp; Interop Spec

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Standalone Cipher Operations
					p
						| Instantiate #[NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") CWebCryptoEncryptionProvider] directly for ad-hoc encryption and decryption, or inject it via 
						NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") IProviderEncryptionOptions
						|  into 
						NuxtLink(to="/providers/request/request-provider") RequestProvider
						|  or 
						NuxtLink(to="/providers/classes/ADataProvider") DataProviders
						| . Inherits key handling from 
						NuxtLink(to="/providers/classes/AEncryptionProvider") AEncryptionProvider
						|  and fulfills the 
						NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptionProvider
						|  contract:
					pre.code-preview.
						import { EncryptionProviderFactory, EEncryptionAlgorithm } from '@katlux/providers'

						// Recommended for row, field, and datatable encryption:
						// Supply a raw 32-byte binary DEK (Uint8Array / Buffer) or an unwrapped non-extractable CryptoKey ADEK
						// (reserve PBKDF2 for user-passphrase KEK derivation via CKeyManager.deriveAuthAndEncryptionKeys).
						const cipher = EncryptionProviderFactory.create({
						    algorithm: EEncryptionAlgorithm.AES_GCM,
						    key: () => useAuth().getUnwrappedAccountDataKey(), // CryptoKey or 32-byte Uint8Array/Buffer
						    kid: 'tenant-v1'
						})

						// Encrypt arbitrary object, string, or array
						const envelope = await cipher.encrypt({
						    account: 'ACC-89123',
						    balance: 45000
						})

						console.log(envelope)
						// {
						//   __encrypted: true,
						//   ciphertext: "5x8Y...",
						//   iv: "9zLp...",
						//   alg: "AES-GCM",
						//   kid: "tenant-v1"
						// }

						// Decrypt back to original object
						const decrypted = await cipher.decrypt(envelope)
						console.log(decrypted.account) // "ACC-89123"
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import { CWebCryptoEncryptionProvider, EncryptionProviderFactory, EEncryptionAlgorithm, RequestProvider } from '@katlux/providers'
						import type { IProviderEncryptionOptions, IRequestOptions } from '@katlux/providers'

						// 1. Static helper to test whether a payload is encrypted
						const isEnc = CWebCryptoEncryptionProvider.isEncrypted(responseBody)

						// 2. Dynamic DEK resolution with async callback (returns unwrapped CryptoKey or 32-byte Uint8Array/Buffer)
						const dynamicCipher = EncryptionProviderFactory.create({
						    algorithm: EEncryptionAlgorithm.AES_GCM,
						    key: async () => await fetchUnwrappedTenantDek(),
						    kid: 'tenant-v1'
						})

						// 3. Field-level encryption on records
						const record = { id: 101, name: 'Alice', ssn: '123-45-6789' }
						const securedRecord = await dynamicCipher.encrypt(record, {
						    fields: ['ssn'] // only 'ssn' is encrypted; 'id' and 'name' remain plaintext
						})

						// 4. Using with RequestProvider
						const rp = new RequestProvider()
						rp.setEncryption({
						    enabled: true,
						    customProvider: dynamicCipher
						})

	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Constructor
				table.api-table
					thead
						tr
							th Parameter
							th Type
							th Description
					tbody
						tr
							td key
							td
								NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") TKeyProvider
								span  (optional)
							td
								| Raw 32-byte binary DEK (#[code Uint8Array] / #[code Buffer]), unwrapped non-extractable native #[code CryptoKey] (ADEK), async key callback, or passphrase string.
								br
								strong 🔑 DEK vs. KEK Architecture: 
								| Always pass a raw 32-byte binary key or unwrapped #[code CryptoKey] ADEK for row, field, and datatable encryption. Reserve passphrase strings + #[code kdf: 'pbkdf2'] for Key Encryption Key (KEK) derivation via #[code CKeyManager.deriveAuthAndEncryptionKeys].
						tr
							td options
							td
								code ICWebCryptoOptions
								span  (optional)
							td
								| Options for KDF and keyring: #[code kdf: 'none' | 'pbkdf2' | 'hkdf'], #[code kdfIterations] (default #[code 600,000], enforced #[code [1,000, maxAllowedIterations]]), #[code maxSaltDerivations], #[code keys] (keyring dictionary), #[code activeKid], #[code allowedKids], #[code allowedAlgorithms], #[code strict], #[code aadFields], #[code baseAad], and #[code onDecryptError]. Saltless #[code PBKDF2]/#[code HKDF] envelopes are rejected (#[code ERR_MISSING_KDF_SALT]) and inbound decryption caches are strictly isolated from outbound encryption caches.
								br
								strong 🛡️ PBKDF2 Salt-Derivation DoS Budget (#[code maxSaltDerivations]): 
								| Batch decryption caps distinct uncached PBKDF2 salts at #[code DEFAULT_MAX_SALT_DERIVATIONS = 5] in #[code strict: true] mode (and #[code 20] in non-strict mode), throwing #[code ERR_KDF_SALT_LIMIT_EXCEEDED] when exceeded. Passing a passphrase with #[code kdf: 'pbkdf2'] directly to row encryption generates a new random 16-byte salt per provider instance (browser sessions, serverless cold starts, or #[code perRowSalt: true] migrations), so decrypting a 25–50 row datatable page across multiple sessions triggers #[code ERR_KDF_SALT_LIMIT_EXCEEDED] and multi-second CPU latency. Use a raw 32-byte DEK or unwrapped #[code CryptoKey] ADEK for record encryption instead.
								br
								strong 💡 Edge / Serverless Recommendation (No Hardcoded Limit): 
								| #[code 600,000] is the recommended default for browser E2EE and standard servers, with no hardcoded edge cap in #[code @katlux/providers]. On constrained edge runtimes that cap WebCrypto PBKDF2 (e.g. Cloudflare Workers at #[code 100,000]), we recommend a raw 32-byte DEK / #[code CryptoKey], #[code kdf: 'hkdf'] (for high-entropy secrets), or #[code kdfIterations: 100_000] (respected even when #[code kdf] is omitted) — or configure whatever count your server/serverless environment supports.

			KPanel
				template(#header) Instance Methods
				table.api-table
					thead
						tr
							th Method
							th Signature
							th Description
					tbody
						tr
							td encrypt
							td
								code
									| encrypt&lt;T = unknown&gt;(data: T, options?: 
									NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptionContext
									| ): Promise&lt;
									NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptedPayload
									|  | T&gt;
							td
								| Encrypts the provided data using AES-256-GCM. Generates a fresh 96-bit random IV for every call. Rotate symmetric DEKs via keyrings (#[code keys] / #[code activeKid]) and #[code reencryptDataset] well before the NIST SP 800-38D limit of 2#[sup 32] (~4.29 billion) field encryptions per key. Automatically binds Authenticated Additional Data (AAD) for record and field contexts (including #[code aadFields]) to prevent transposition tampering. If PBKDF2/HKDF is enabled, embeds the generated salt and KDF type into the envelope.
						tr
							td decrypt
							td
								code
									| decrypt&lt;T = unknown&gt;(payload: 
									NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptedPayload
									|  | T, options?: 
									NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptionContext
									| ): Promise&lt;T&gt;
							td
								| Decrypts an #[NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptedPayload] envelope. Enforces strict 12-byte (96-bit) AES-GCM IV length, 16-byte authentication tag, strict mode, allowed algorithms, and allowed kids whitelisting. Validates Authenticated Additional Data (AAD) for tamper detection, with automatic backward compatibility fallback for legacy envelopes without field AAD.
						tr
							td warmupKey
							td
								code warmupKey(options?: IEncryptionContext): Promise&lt;void&gt;
							td Pre-derives and caches the underlying native #[code CryptoKey] instance to eliminate derivation latency on high-throughput calls. Warms all keyring keys concurrently when configured with #[code keys].
						tr
							td setKeyring
							td
								code setKeyring(keys: Record&lt;string, TKeyProvider | IKeyPair&gt;, activeKid?: string): void
							td Registers or updates the multi-key dictionary for zero-downtime key rotation.
						tr
							td setActiveKid
							td
								code setActiveKid(kid: string): void
							td Designates which key identifier from the registered keyring is used for all outbound encryption envelopes.
						tr
							td setDefaultKey
							td
								code
									| setDefaultKey(key: 
									NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") TKeyProvider
									| ): void
							td Updates the default key or key provider function on this provider instance (inherited from #[NuxtLink(to="/providers/classes/AEncryptionProvider") AEncryptionProvider]).
						tr
							td getDefaultKey
							td
								code
									| getDefaultKey(): 
									NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") TKeyProvider
									|  | undefined
							td Returns the currently set default key or key provider callback.


			KPanel
				template(#header) Static Methods
				table.api-table
					thead
						tr
							th Method
							th Signature
							th Description
					tbody
						tr
							td isEncrypted
							td: code static isEncrypted(payload: unknown): boolean
							td Utility function that inspects a payload and returns #[code true] if it conforms to the #[NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptedPayload] envelope format (#[code __encrypted === true]).

			KPanel
				template(#header) Related Classes &amp; Interfaces
				table.api-table
					thead
						tr
							th Symbol
							th Category
							th Description
					tbody
						tr
							td
								NuxtLink(to="/providers/classes/AEncryptionProvider") AEncryptionProvider
							td Abstract Class
							td Foundational base class that CWebCryptoEncryptionProvider extends
						tr
							td
								NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptionProvider
							td Interface
							td Cipher adapter interface fulfilled by CWebCryptoEncryptionProvider
						tr
							td
								NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") IProviderEncryptionOptions
							td Interface
							td Configuration schema accepted by RequestProvider and DataProvider instances
						tr
							td
								NuxtLink(to="/providers/request/request-provider") RequestProvider
							td Class
							td Underlying HTTP engine supporting transparent client-side encryption
						tr
							td
								NuxtLink(to="/providers/interfaces/IRequestOptions") IRequestOptions
							td Interface
							td Per-request options configuration (including encryption overrides)
						tr
							td
								NuxtLink(to="/providers/request/encryption") Payload Encryption Guide
							td Guide
							td Architecture overview and live interactive demo
						tr
							td
								NuxtLink(to="/providers/encryption/wire-format") Cross-Language Wire Format &amp; Interop
							td Specification
							td JSON UTF-8 plaintext framing, ciphertext+tag layout, canonical-field-v1 AAD grammar, DB auto-increment INSERT pitfall, resolveSalt rules, and lp1 blind-index interop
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
