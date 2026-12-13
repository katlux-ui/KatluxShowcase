<template lang="pug">
h1 CECDHEncryptionProvider Class
p.api-description Modern Asymmetric / Hybrid encryption provider using #[strong Elliptic Curve Diffie-Hellman (ECDH)] with #[strong HKDF] key derivation and #[strong AES-GCM-256] authenticated encryption. Offers fast key agreement, compact key sizes, and sender-side freshness via ephemeral key pairs.

p
	NuxtLink(to="/providers/classes/AEncryptionProvider") 🏛️ AEncryptionProvider (Base Class)
	|  · 
	NuxtLink(to="/providers/classes/CRSAEncryptionProvider") 🔐 CRSAEncryptionProvider (RSA)
	|  · 
	NuxtLink(to="/providers/classes/CKeyManager") 🧰 CKeyManager (Key Utilities)
	|  · 
	NuxtLink(to="/providers/interfaces/IKeyPair") 🔑 IKeyPair Interface

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Ephemeral-Static ECDH Key Agreement
					p
						| For every encryption call, #[NuxtLink(to="/providers/classes/CECDHEncryptionProvider") CECDHEncryptionProvider] generates a one-time #[strong ephemeral ECDH key pair]. It performs key agreement with the recipient's static public key, derives an AES-GCM key via HKDF, and embeds the ephemeral public key (#[code epk]) in the envelope. Note: Because the recipient uses a persistent static keypair, sender freshness is guaranteed, but prospective compromise of the recipient private key allows retrospective decryption of past ciphertexts.
					pre.code-preview.
						import { CECDHEncryptionProvider } from '@katlux/providers'

						// 1. Generate recipient's persistent ECDH keypair (e.g. NIST P-256)
						const recipientKeys = await CECDHEncryptionProvider.generateKeyPair('P-256')

						// 2. Sender encrypts with recipient's public key
						const sender = new CECDHEncryptionProvider(recipientKeys.publicKey)
						const envelope = await sender.encrypt({
						    ledgerAccount: 'ACC-MAIN',
						    secretBalance: 154000
						})

						console.log(envelope)
						// {
						//   __encrypted: true,
						//   ciphertext: "y9Jq...",
						//   iv: "12-byte-iv...",
						//   epk: { kty: "EC", crv: "P-256", x: "...", y: "..." },
						//   alg: "ECDH-P-256+AES-GCM-256"
						// }

						// 3. Recipient decrypts with private key
						const recipient = new CECDHEncryptionProvider(undefined, recipientKeys.privateKey)
						const decrypted = await recipient.decrypt(envelope)
						console.log(decrypted.ledgerAccount) // "ACC-MAIN"
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import { CECDHEncryptionProvider, CKeyManager } from '@katlux/providers'

						// ── Enterprise Multi-User Role Pattern ───────────────────
						// Scenario: An Account has an Account Symmetric Key (ASK).
						// Any authorized user with a role on the account can decrypt the ASK.

						// 1. Generate the Account Symmetric Key (ASK)
						const askKey = await CKeyManager.generateAESKey(256, 'AES-GCM')

						// 2. Each authorized user has an ECDH keypair
						const userAliceKeys = await CECDHEncryptionProvider.generateKeyPair('P-256')
						const userBobKeys   = await CECDHEncryptionProvider.generateKeyPair('P-256')

						// 3. Wrap ASK for Alice using ECDH
						const aliceProvider = new CECDHEncryptionProvider(userAliceKeys.publicKey)
						const rawAskBytes = await CKeyManager.exportAESKey(askKey)
						const wrappedForAlice = await aliceProvider.encrypt(rawAskBytes)

						// 4. Wrap ASK for Bob using ECDH
						const bobProvider = new CECDHEncryptionProvider(userBobKeys.publicKey)
						const wrappedForBob = await bobProvider.encrypt(rawAskBytes)

						// 5. When Alice logs in, she unwraps the ASK using her private key:
						const aliceReceiver = new CECDHEncryptionProvider(undefined, userAliceKeys.privateKey)
						const aliceUnwrappedRaw = await aliceReceiver.decrypt(wrappedForAlice)
						const aliceAsk = await CKeyManager.importAESKey(aliceUnwrappedRaw)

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
							td recipientPublicKey
							td
								code CryptoKey
								span  (optional)
							td Recipient's ECDH public key used for key agreement during encryption.
						tr
							td recipientPrivateKey
							td
								code CryptoKey
								span  (optional)
							td Recipient's ECDH private key used for key agreement during decryption.
						tr
							td curve
							td
								code 'P-256' | 'P-384' | 'P-521'
							td NIST elliptic curve identifier (default: #[code 'P-256']).
						tr
							td options
							td
								code IBaseEncryptionProviderOptions
								span  (optional)
							td Alternatively pass an options object (or #[code CECDHEncryptionProvider.create(options)]) with #[code recipientPublicKey], #[code recipientPrivateKey], #[code senderSigningPrivateKey], #[code senderVerifyPublicKey], #[code pinningStore], and #[code pinEntityId]. Configuring #[code senderVerifyPublicKey] enforces sender signatures by default.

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
								code generateKeyPair(curve?: 'P-256' | 'P-384' | 'P-521'): Promise&lt;IKeyPair&gt;
							td Generates an ECDH public/private key pair on the designated elliptic curve.
						tr
							td exportPublicKey
							td
								code exportPublicKey(key: CryptoKey): Promise&lt;JsonWebKey&gt;
							td Exports an ECDH public key as a portable JsonWebKey (JWK).
						tr
							td exportPrivateKey
							td
								code exportPrivateKey(key: CryptoKey): Promise&lt;JsonWebKey&gt;
							td Exports an ECDH private key as a JsonWebKey (JWK).
						tr
							td importPublicKey
							td
								code importPublicKey(jwk: JsonWebKey, curve?: TECDHCurve): Promise&lt;CryptoKey&gt;
							td Imports an ECDH public key from a JsonWebKey (JWK).
						tr
							td importPrivateKey
							td
								code importPrivateKey(jwk: JsonWebKey, curve?: TECDHCurve): Promise&lt;CryptoKey&gt;
							td Imports an ECDH private key from a JsonWebKey (JWK).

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
							td Generates an ephemeral key pair, agrees shared secret with recipient public key, derives AES key via HKDF, and outputs envelope with #[code epk].
						tr
							td decrypt
							td
								code decrypt&lt;T = unknown&gt;(payload: IEncryptedPayload | T, options?: IEncryptionContext): Promise&lt;T&gt;
							td Imports #[code epk] from envelope, agrees shared secret with private key, derives identical AES key via HKDF, and decrypts ciphertext.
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
