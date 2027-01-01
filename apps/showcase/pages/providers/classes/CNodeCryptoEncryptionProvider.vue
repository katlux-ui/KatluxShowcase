<template lang="pug">
h1 CNodeCryptoEncryptionProvider Class
p.api-description #[strong Server-Side Feature (Nuxt / Node.js):] Synchronous AES-GCM-256 encryption provider powered by Node.js native #[code node:crypto]. Delivers 100% binary interoperability with #[NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") CWebCryptoEncryptionProvider] while supporting non-async synchronous operations (#[code encryptSync], #[code decryptSync]). For browser encryption in Vue 3 or Nuxt clients, use #[code CWebCryptoEncryptionProvider] or #[code CWebCryptoAESCBCProvider].

p
	NuxtLink(to="/providers/classes/AEncryptionProvider") 🏛️ AEncryptionProvider (Base Class)
	|  · 
	NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") 🔒 CWebCryptoEncryptionProvider (Web Crypto)
	|  · 
	NuxtLink(to="/providers/interfaces/IEncryptionProvider") 🔌 IEncryptionProvider Interface
	|  · 
	NuxtLink(to="/providers/request/encryption") 📖 Encryption &amp; SSR Security Guide

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Synchronous Node.js Encryption
					p
						| Ideal for Node.js Nitro server routes, background jobs, worker threads, and CLI tools where synchronous encryption without Promise overhead is preferred. On V8 isolate edge runtimes without #[code node:crypto] (such as Cloudflare Workers / Pages Functions), use #[NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") CWebCryptoEncryptionProvider] lazily inside request handlers instead (or keep #[code decryptOnSSR: false] with client-only keys for true zero-knowledge E2EE):
					pre.code-preview.
						import { EncryptionProviderFactory, EEncryptionAlgorithm } from '@katlux/providers'

						// Decode a raw 32-byte binary DEK (Buffer / Uint8Array) from a KMS or server-only env var
						// so record encryption bypasses PBKDF2 and avoids salt-budget exhaustion across cold starts.
						const serverDek = Buffer.from(process.env.DATA_KEY_BASE64!, 'base64')
						const cipher = EncryptionProviderFactory.create({
						    algorithm: EEncryptionAlgorithm.NODE_CRYPTO,
						    key: serverDek,
						    kid: 'server-v1'
						})

						// 1. Synchronous encryption
						const envelope = cipher.encryptSync({
						    action: 'SYSTEM_AUDIT',
						    timestamp: Date.now()
						})

						console.log(envelope)
						// {
						//   __encrypted: true,
						//   ciphertext: "combined-cipher-and-tag...",
						//   iv: "12-byte-iv...",
						//   alg: "AES-GCM"
						// }

						// 2. Synchronous decryption
						const data = cipher.decryptSync(envelope)
						console.log(data.action) // "SYSTEM_AUDIT"
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import { CNodeCryptoEncryptionProvider, CWebCryptoEncryptionProvider } from '@katlux/providers'

						// ── Full Cross-Platform Interoperability ─────────────────
						// Decode a raw 32-byte binary DEK (Buffer / Uint8Array) from protected configuration
						const sharedDek = Buffer.from(process.env.DATA_KEY_BASE64!, 'base64')

						// Server creates and encrypts payload synchronously
						const nodeProvider = new CNodeCryptoEncryptionProvider(sharedDek)
						const serverEnvelope = nodeProvider.encryptSync({ message: 'Hello from Node!' })

						// Browser client receives envelope and decrypts asynchronously using WebCrypto
						const webProvider = new CWebCryptoEncryptionProvider(sharedDek)
						const clientDecrypted = await webProvider.decrypt(serverEnvelope)
						console.log(clientDecrypted.message) // "Hello from Node!"

						// Browser client encrypts; Server decrypts synchronously
						const clientEnvelope = await webProvider.encrypt({ reply: 'Hello from Browser!' })
						const serverDecrypted = nodeProvider.decryptSync(clientEnvelope)
						console.log(serverDecrypted.reply) // "Hello from Browser!"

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
							td Passphrase string, Buffer, or synchronous key generator function.
						tr
							td options
							td
								code ICNodeCryptoOptions
								span  (optional)
							td Options for KDF and keyring: #[code kdf: 'none' | 'pbkdf2' | 'hkdf'], #[code kdfIterations] (default #[code 600,000], enforced #[code [1,000, maxAllowedIterations]]), #[code maxAllowedIterations], #[code keys] (keyring dictionary), #[code activeKid], #[code allowedKids], #[code allowedAlgorithms], #[code strict] (strict injection checks), and #[code onDecryptError]. Saltless #[code PBKDF2]/#[code HKDF] envelopes are rejected (#[code ERR_MISSING_KDF_SALT]) and inbound decryption caches are strictly isolated from outbound encryption caches.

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
							td encryptSync
							td
								code encryptSync&lt;T = unknown&gt;(data: T, options?: IEncryptionContext): IEncryptedPayload | T
							td Synchronously encrypts data using #[code aes-256-gcm]. Appends the 16-byte auth tag to the ciphertext for direct Web Crypto compatibility.
						tr
							td decryptSync
							td
								code decryptSync&lt;T = unknown&gt;(payload: IEncryptedPayload | T, options?: IEncryptionContext): T
							td Synchronously verifies the 12-byte (96-bit) IV, 16-byte authentication tag, and decrypts payload. Respects strict mode and algorithm whitelisting.
						tr
							td warmupKeySync
							td
								code warmupKeySync(): void
							td Synchronously pre-derives and caches all keys in the keyring to eliminate derivation overhead in Node request cycles.
						tr
							td encrypt
							td
								code encrypt&lt;T = unknown&gt;(data: T, options?: IEncryptionContext): Promise&lt;IEncryptedPayload | T&gt;
							td Asynchronous wrapper fulfilling the #[NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptionProvider] contract.
						tr
							td decrypt
							td
								code decrypt&lt;T = unknown&gt;(payload: IEncryptedPayload | T, options?: IEncryptionContext): Promise&lt;T&gt;
							td Asynchronous wrapper fulfilling the #[NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptionProvider] contract.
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
