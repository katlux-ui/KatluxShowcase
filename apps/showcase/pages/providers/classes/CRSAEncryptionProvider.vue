<template lang="pug">
h1 CRSAEncryptionProvider Class
p.api-description Asymmetric / Hybrid encryption provider combining #[strong RSA-OAEP] (2048 or 4096-bit) with #[strong AES-GCM-256]. Enables encrypting payloads of arbitrary size using a recipient's public key, where only the recipient holding the private key can decrypt.

p
	NuxtLink(to="/providers/classes/AEncryptionProvider") 🏛️ AEncryptionProvider (Base Class)
	|  · 
	NuxtLink(to="/providers/classes/CECDHEncryptionProvider") 🔐 CECDHEncryptionProvider (ECDH)
	|  · 
	NuxtLink(to="/providers/classes/CKeyManager") 🧰 CKeyManager (Key Utilities)
	|  · 
	NuxtLink(to="/providers/interfaces/IKeyPair") 🔑 IKeyPair Interface

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Hybrid RSA-OAEP Encryption
					p
						| Direct RSA encryption cannot encrypt data larger than ~446 bytes (RSA-4096). #[NuxtLink(to="/providers/classes/CRSAEncryptionProvider") CRSAEncryptionProvider] solves this by generating an ephemeral 256-bit AES-GCM data key, encrypting the payload with AES-GCM, and wrapping the AES key with the recipient's RSA-OAEP public key:
					pre.code-preview.
						import { CRSAEncryptionProvider } from '@katlux/providers'

						// 1. Generate an RSA-4096 key pair
						const keyPair = await CRSAEncryptionProvider.generateKeyPair(4096)

						// 2. Encrypt using the recipient's public key
						const encryptor = new CRSAEncryptionProvider(keyPair.publicKey)
						const envelope = await encryptor.encrypt({
						    accountLedger: 'LEDGER-MAIN',
						    secretData: 'Sensitive financial statement'
						})

						console.log(envelope)
						// {
						//   __encrypted: true,
						//   ciphertext: "x7Km...",
						//   iv: "9zLp...",
						//   wrappedKey: "rsa-wrapped-aes-key...",
						//   alg: "RSA-OAEP-4096+AES-GCM-256"
						// }

						// 3. Decrypt using the recipient's private key
						const decryptor = new CRSAEncryptionProvider(undefined, keyPair.privateKey)
						const decrypted = await decryptor.decrypt(envelope)
						console.log(decrypted.accountLedger) // "LEDGER-MAIN"
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import { CRSAEncryptionProvider } from '@katlux/providers'

						// 1. Export keys as portable JWK for storage or transmission
						const pubJwk = await CRSAEncryptionProvider.exportPublicKey(keyPair.publicKey)
						const privJwk = await CRSAEncryptionProvider.exportPrivateKey(keyPair.privateKey)

						// 2. Import JWK keys on another client / device
						const importedPub = await CRSAEncryptionProvider.importPublicKey(pubJwk)
						const importedPriv = await CRSAEncryptionProvider.importPrivateKey(privJwk)

						// 3. Encrypt large payloads (> 10 MB) seamlessly via hybrid AES-GCM
						const largeReport = { data: new Array(50000).fill({ item: 'audit' }) }
						const provider = new CRSAEncryptionProvider(importedPub, importedPriv)
						const enc = await provider.encrypt(largeReport)
						const dec = await provider.decrypt(enc)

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
							td publicKey
							td
								code CryptoKey
								span  (optional)
							td RSA-OAEP public key used for encrypting and wrapping the AES data key.
						tr
							td privateKey
							td
								code CryptoKey
								span  (optional)
							td RSA-OAEP private key used for unwrapping and decrypting the payload.
						tr
							td options
							td
								code IBaseEncryptionProviderOptions
								span  (optional)
							td Alternatively pass an options object (or #[code CRSAEncryptionProvider.create(options)]) with #[code publicKey], #[code privateKey], #[code senderSigningPrivateKey], #[code senderVerifyPublicKey], #[code pinningStore], and #[code pinEntityId]. Configuring #[code senderVerifyPublicKey] enforces sender signatures by default.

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
							td generateKeyPair
							td
								code generateKeyPair(bits?: 2048 | 4096): Promise&lt;IKeyPair&gt;
							td Generates an RSA-OAEP public/private key pair (default: 4096 bits, SHA-256).
						tr
							td exportPublicKey
							td
								code exportPublicKey(key: CryptoKey): Promise&lt;JsonWebKey&gt;
							td Exports an RSA public key as a portable JsonWebKey (JWK).
						tr
							td exportPrivateKey
							td
								code exportPrivateKey(key: CryptoKey): Promise&lt;JsonWebKey&gt;
							td Exports an RSA private key as a JsonWebKey (JWK).
						tr
							td importPublicKey
							td
								code importPublicKey(jwk: JsonWebKey): Promise&lt;CryptoKey&gt;
							td Imports an RSA public key from a JsonWebKey (JWK).
						tr
							td importPrivateKey
							td
								code importPrivateKey(jwk: JsonWebKey): Promise&lt;CryptoKey&gt;
							td Imports an RSA private key from a JsonWebKey (JWK).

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
								code encrypt&lt;T = unknown&gt;(data: T, options?: IEncryptionContext): Promise&lt;IEncryptedPayload | T&gt;
							td Generates an ephemeral AES-GCM data key, encrypts the data, wraps the AES key with the public key, and returns the envelope.
						tr
							td decrypt
							td
								code decrypt&lt;T = unknown&gt;(payload: IEncryptedPayload | T, options?: IEncryptionContext): Promise&lt;T&gt;
							td Unwraps the AES data key using the private key and decrypts the ciphertext.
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
