<template lang="pug">
h1 CWebCryptoAESCBCProvider Class
p.api-description Authenticated AES-CBC-256 encryption provider implementing #[strong Encrypt-then-MAC] using HMAC-SHA-256. Designed for legacy storage compatibility and environments requiring CBC cipher mode, with complete protection against padding oracle and bit-flipping attacks.

p
	NuxtLink(to="/providers/classes/AEncryptionProvider") 🏛️ AEncryptionProvider (Base Class)
	|  · 
	NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") 🔒 CWebCryptoEncryptionProvider (AES-GCM)
	|  · 
	NuxtLink(to="/providers/interfaces/IEncryptionProvider") 🔌 IEncryptionProvider Interface
	|  · 
	NuxtLink(to="/providers/request/encryption") 📖 Encryption &amp; SSR Security Guide

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Authenticated AES-CBC Cipher
					p
						| #[NuxtLink(to="/providers/classes/CWebCryptoAESCBCProvider") CWebCryptoAESCBCProvider] derives two distinct 256-bit keys from your passphrase: one for AES-CBC and one for HMAC-SHA-256. The HMAC tag is computed over the IV and ciphertext and verified prior to CBC decryption:
					pre.code-preview.
						import { CWebCryptoAESCBCProvider } from '@katlux/providers'

						// In production, retrieve credentials dynamically from environment variables or KMS:
						const cipher = new CWebCryptoAESCBCProvider(() => fetchLegacyPassphraseFromVault())

						// Encrypt payload
						const envelope = await cipher.encrypt({
						    transactionId: 'TX-49210',
						    amount: 1250.00
						})

						console.log(envelope)
						// {
						//   __encrypted: true,
						//   ciphertext: "8fK9...",
						//   iv: "16-byte-iv...",
						//   tag: "hmac-sha256-tag...",
						//   alg: "AES-CBC-256+HMAC-SHA-256"
						// }

						// Decrypt payload
						const decrypted = await cipher.decrypt(envelope)
						console.log(decrypted.transactionId) // "TX-49210"
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import { CWebCryptoAESCBCProvider, RequestProvider } from '@katlux/providers'

						// 1. With PBKDF2 Key Derivation
						const secureCipher = new CWebCryptoAESCBCProvider('user-passphrase', {
						    kdf: 'pbkdf2',
						    kdfIterations: 310_000,
						    kdfHash: 'SHA-512'
						})

						// 2. Field-level encryption
						const record = { id: 1, name: 'Alice', ssn: '123-45-6789' }
						const secured = await secureCipher.encrypt(record, { fields: ['ssn'] })

						// 3. Registering with RequestProvider
						const rp = new RequestProvider()
						rp.setEncryption({
						    enabled: true,
						    customProvider: secureCipher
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
							td Secret passphrase string, CryptoKey, or async key callback function.
						tr
							td options
							td
								code ICWebCryptoAESCBCOptions
								span  (optional)
							td Configuration object for KDF strategy (#[code kdf: 'none' | 'pbkdf2' | 'hkdf'], #[code kdfIterations], #[code kdfHash], #[code kdfSalt]).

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
							td Encrypts data into an AES-CBC envelope with a 16-byte random IV and HMAC-SHA-256 authentication tag.
						tr
							td decrypt
							td
								code
									| decrypt&lt;T = unknown&gt;(payload: 
									NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptedPayload
									|  | T, options?: 
									NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptionContext
									| ): Promise&lt;T&gt;
							td Verifies HMAC tag first, then decrypts CBC ciphertext. Rejects immediately if HMAC tag is missing or invalid.
						tr
							td warmupKey
							td
								code warmupKey(options?: IEncryptionContext): Promise&lt;void&gt;
							td Pre-derives and caches the underlying CryptoKey instances.

			KPanel
				template(#header) Security Considerations: GCM vs CBC
				p
					| #[strong Recommendation:] For all new Katlux projects, prefer #[NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") CWebCryptoEncryptionProvider] (AES-GCM). AES-GCM provides built-in hardware-accelerated authentication tags and does not require separate HMAC verification. Use #[code CWebCryptoAESCBCProvider] when integrating with legacy backend services or external databases that mandate CBC mode.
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
