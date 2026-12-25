<template lang="pug">
h1 AEncryptionProvider Abstract Class
p.api-description The foundational abstract base class that powers cryptographic operations in the Katlux ecosystem. It implements #[NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptionProvider], manages key storage and lifecycle, and defines the contract required for custom cipher adapters.

p
	NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") 🔒 CWebCryptoEncryptionProvider (Default Implementation)
	|  · 
	NuxtLink(to="/providers/interfaces/IEncryptionProvider") 🔌 IEncryptionProvider Interface
	|  · 
	NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") 📋 IProviderEncryptionOptions
	|  · 
	NuxtLink(to="/providers/request/encryption") 📖 Encryption &amp; SSR Security Guide

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Extending AEncryptionProvider
					p
						| Subclass #[NuxtLink(to="/providers/classes/AEncryptionProvider") AEncryptionProvider] to create custom cipher drivers (e.g., Cloud KMS, WebWorker-offloaded cryptography, or ChaCha20-Poly1305). Alongside 
						NuxtLink(to="/providers/classes/ADataProvider") ADataProvider
						|  and 
						NuxtLink(to="/providers/classes/ACacheProvider") ACacheProvider
						| , it forms the foundational triad of Katlux base classes.
					pre.code-preview.
						import { AEncryptionProvider, type IEncryptedPayload, type IEncryptionContext } from '@katlux/providers'

						export class CMyCustomEncryptionProvider extends AEncryptionProvider {
						    async encrypt&lt;T = unknown&gt;(data: T, options?: IEncryptionContext): Promise&lt;IEncryptedPayload | T&gt; {
						        const key = options?.key || this.getDefaultKey()
						        // Implement custom encryption logic
						        return {
						            __encrypted: true,
						            ciphertext: '...',
						            iv: '...',
						            alg: 'CUSTOM-CIPHER'
						        }
						    }

						    async decrypt&lt;T = unknown&gt;(payload: IEncryptedPayload | T, options?: IEncryptionContext): Promise&lt;T&gt; {
						        if (!payload || typeof payload !== 'object' || !('__encrypted' in payload)) return payload as T
						        const key = options?.key || this.getDefaultKey()
						        // Implement custom decryption logic
						        return JSON.parse(decryptedText) as T
						    }
						}
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import { AEncryptionProvider, CAPIFlatClientDataProvider } from '@katlux/providers'
						import type { IEncryptedPayload, IEncryptionContext, IProviderEncryptionOptions } from '@katlux/providers'

						// 1. Define custom provider extending AEncryptionProvider
						export class CCustomKmsProvider extends AEncryptionProvider {
						    constructor(kmsEndpoint: string) {
						        super()
						        this.endpoint = kmsEndpoint
						    }

						    async encrypt&lt;T = unknown&gt;(data: T, options?: IEncryptionContext): Promise&lt;IEncryptedPayload | T&gt; {
						        const key = options?.key || this.getDefaultKey()
						        const res = await fetch(`${this.endpoint}/encrypt`, {
						            method: 'POST',
						            body: JSON.stringify({ data, key })
						        })
						        return await res.json()
						    }

						    async decrypt&lt;T = unknown&gt;(payload: IEncryptedPayload | T, options?: IEncryptionContext): Promise&lt;T&gt; {
						        if (!payload || typeof payload !== 'object' || !('__encrypted' in payload)) return payload as T
						        const key = options?.key || this.getDefaultKey()
						        const res = await fetch(`${this.endpoint}/decrypt`, {
						            method: 'POST',
						            body: JSON.stringify({ payload, key })
						        })
						        return await res.json()
						    }
						}

						// 2. Supply instance to DataProvider via customProvider
						const customerProvider = new CAPIFlatClientDataProvider({
						    apiUrl: '/api/customers',
						    encryption: {
						        enabled: true,
						        customProvider: new CCustomKmsProvider('https://kms.internal.company')
						    }
						})

	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Constructor &amp; Key Management
				table.api-table
					thead
						tr
							th Member
							th Type / Signature
							th Description
					tbody
						tr
							td constructor
							td
								code
									| constructor(key?: 
									NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") TKeyProvider
									| )
							td
								| Initializes the provider with an optional default secret key, native #[code CryptoKey], or async callback (#[NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") TKeyProvider]).
						tr
							td setDefaultKey
							td
								code
									| setDefaultKey(key: 
									NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") TKeyProvider
									| ): void
							td Updates the default encryption key or key-resolution callback.
						tr
							td getDefaultKey
							td
								code
									| getDefaultKey(): 
									NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") TKeyProvider
									|  | undefined
							td Returns the currently configured default key or callback.

			KPanel
				template(#header) Abstract Methods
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
									| abstract encrypt&lt;T = unknown&gt;(data: T, options?: 
									NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptionContext
									| ): Promise&lt;
									NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptedPayload
									|  | T&gt;
							td
								| Encrypts the provided plaintext data into an #[NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptedPayload] envelope or field-encrypted record. Accepts #[NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptionContext] options.
						tr
							td decrypt
							td
								code
									| abstract decrypt&lt;T = unknown&gt;(payload: 
									NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptedPayload
									|  | T, options?: 
									NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptionContext
									| ): Promise&lt;T&gt;
							td
								| Decrypts an #[NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptedPayload] envelope back into plaintext. Must return non-encrypted data unchanged.
						tr
							td warmupKey
							td
								code warmupKey(options?: IEncryptionContext): Promise&lt;void&gt;
							td Pre-warms the key cache slot (#[code _cachedKey]) for subsequent high-throughput operations. Default implementation invokes #[code encrypt('')]. When configured with #[code keys], warms all keyring keys concurrently.
						tr
							td setKeyring
							td
								code setKeyring(keys: Record&lt;string, TKeyProvider | IKeyPair&gt;, activeKid?: string): void
							td Registers or updates the multi-key dictionary for zero-downtime key rotation, eagerly validating every key entry with #[code ERR_INVALID_KEY_TYPE] (respecting #[code _allowsCbcKeyPair()] and #[code _allowsAsymmetricKeyPair()]).
						tr
							td setHmacKey
							td
								code setHmacKey(key: TKeyProvider): void
							td Configures the dedicated blind-index HMAC key, eagerly validating key material with #[code ERR_INVALID_KEY_TYPE] and rejecting reuse of the active data encryption key (#[code ERR_BIDX_KEY_REUSE_FORBIDDEN]).
						tr
							td computeBlindIndex
							td
								code computeBlindIndex(value: unknown, hmacKeyOrOptions?: CryptoKey | TKeyProvider | IBlindIndexOptions, options?: IBlindIndexOptions): Promise&lt;string&gt;
							td Computes a deterministic HMAC-SHA256 blind-index token. Only plain objects containing strictly valid #[code IBlindIndexOptions] keys are treated as options; encryption options bags (e.g. #[code { key, kid }]) and invalid key types fail closed with #[code ERR_INVALID_KEY_TYPE] instead of falling back to #[code _hmacKey].
						tr
							td setActiveKid
							td
								code setActiveKid(kid: string): void
							td Designates which key identifier from the registered keyring is used for all outbound encryption envelopes.
						tr
							td clearKeyring
							td
								code clearKeyring(): void
							td Wipes the multi-key dictionary, allowed kids list, and active kid from memory.
						tr
							td clearKeys / dispose
							td
								code clearKeys(): void / dispose(): void
							td Clears default keys, HMAC blind-index keys, keyrings, and signature keys from memory (recommended on logout).
						tr
							td normalizeUrl (static)
							td
								code static normalizeUrl(rawUrl?: string, options?: INormalizeUrlOptions): string
							td Deterministically normalizes a request URL for transport AAD context binding. Preserves all query parameters (including #[code cb], #[code timestamp], #[code _], and #[code _t]) by default unless #[code options.stripQueryParams] is configured.

			KPanel
				template(#header) Protected Extension Hooks (Subclassing)
				p.api-description
					strong Advanced / Internal Subclassing API: 
					| The following #[code protected] abstract contracts and hooks are intended for custom cipher subclasses extending #[code AEncryptionProvider], not for direct application calls.
				table.api-table
					thead
						tr
							th Method
							th Signature
							th Description
					tbody
						tr
							td
								code protected abstract _assertSupportedEnvelopeAlgorithm
							td
								code _assertSupportedEnvelopeAlgorithm(alg?: string): void
							td Validates that an incoming envelope's #[code alg] header is supported by the subclass before decryption.
						tr
							td
								code protected abstract _resolveEncryptKeyMaterial
							td
								code _resolveEncryptKeyMaterial(options?: IEncryptionContext, session?: IEncryptRecordSession): Promise&lt;any&gt;
							td Resolves or derives the cryptographic key material needed to seal a payload.
						tr
							td
								code protected abstract _sealPayload
							td
								code _sealPayload(plaintextBytes: Uint8Array, keyMaterial: any, aadBytes: Uint8Array | undefined, options?: IEncryptionContext): Promise&lt;IEncryptedPayload&gt;
							td Performs the low-level authenticated encryption of plaintext bytes into an #[code IEncryptedPayload] envelope.
						tr
							td
								code protected abstract _resolveDecryptKeyMaterial
							td
								code _resolveDecryptKeyMaterial(payload: IEncryptedPayload, options?: IEncryptionContext, session?: IDecryptBatchSession): Promise&lt;any&gt;
							td Resolves or derives the cryptographic key material needed to unseal an envelope.
						tr
							td
								code protected abstract _unsealPayload
							td
								code _unsealPayload(payload: IEncryptedPayload, keyMaterial: any, aadBytes: Uint8Array | undefined, options?: IEncryptionContext): Promise&lt;ArrayBuffer | Uint8Array&gt;
							td Performs the low-level authenticated decryption and returns raw plaintext bytes.
						tr
							td
								code protected _allowsCbcKeyPair
							td
								code _allowsCbcKeyPair(): boolean
							td Returns #[code true] if the subclass accepts separate encryption + MAC key pairs (overridden by AES-CBC).
						tr
							td
								code protected _allowsAsymmetricKeyPair
							td
								code _allowsAsymmetricKeyPair(): boolean
							td Returns #[code true] if the subclass accepts asymmetric key pair containers (#[code { publicKey, privateKey }] / #[code { recipientPublicKey, recipientPrivateKey }]) in keyrings (overridden by RSA-OAEP and ECDH).
						tr
							td
								code protected _assertKdfAllowed
							td
								code _assertKdfAllowed(kdf: string, isEncrypt: boolean, options?: IEncryptionContext): void
							td Enforces the KDF strategy allow-list (#[code pbkdf2], #[code hkdf], #[code none]) and rejects #[code kdf: 'none'] on encryption.
						tr
							td
								code protected resolveRawKey
							td
								code resolveRawKey(keyProvider?: TCbcKeyProvider | IKeyPair): Promise&lt;TRawKey&gt;
							td Evaluates key callbacks, keyring entries, or #[code defaultKey] using nullish-only fallback (#[code undefined]/#[code null]) and fails closed with #[code ERR_INVALID_KEY_TYPE] or an empty-key error on explicit falsy invalid values (#[code 0], #[code false], #[code NaN], #[code '']).
						tr
							td
								code protected _resolveEffectiveAad / _bindFieldAad
							td
								code _resolveEffectiveAad(options?, isDecrypt?) / _bindFieldAad(data, field, options?)
							td Resolves effective Additional Authenticated Data (AAD) and binds per-field contextual AAD for record encryption.
						tr
							td
								code protected _validateEnvelopeMetadata
							td
								code _validateEnvelopeMetadata(payload: any, options?: IEncryptionContext): Error | undefined
							td Validates envelope algorithm, #[code kid] allow-list, KDF iterations, and AAD policies prior to decryption.
						tr
							td
								code protected _resolveOutboundKeyringOptions / _resolveDecryptionKeyForEnvelope
							td
								code _resolveOutboundKeyringOptions(options?) / _resolveDecryptionKeyForEnvelope(payload, options?)
							td Resolves active outbound keyring entry for encryption or matches #[code payload.kid] against the keyring for decryption.
						tr
							td
								code protected _getActiveDecryptionKey / _getDefaultFallbackKey
							td
								code _getActiveDecryptionKey() / _getDefaultFallbackKey()
							td Subclass hooks returning the active cached decryption key or asymmetric fallback private key.
						tr
							td
								code protected _beginEncryptRecordSession / _beginDecryptBatchSession
							td
								code _beginEncryptRecordSession(options?) / _beginDecryptBatchSession(options?)
							td Optional session lifecycle hooks to share derived keys or wrapped DEKs across fields/rows in a batch, paired with #[code _releaseEncryptKeyMaterial] and #[code _releaseDecryptKeyMaterial].
						tr
							td
								code protected _prepareFieldDecryptContext / _finalizeDecryptedRecord
							td
								code _prepareFieldDecryptContext(item, field, payload, options?) / _finalizeDecryptedRecord(item, result, options?)
							td Hooks for transforming per-field decryption context or post-processing a decrypted record.
						tr
							td
								code protected _handleDecryptError
							td
								code _handleDecryptError(err, record, field, value, index, options?): any
							td Centralized decryption error handler supporting strict throw vs. graceful fallback modes.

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
								NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") CWebCryptoEncryptionProvider
							td Class
							td Native AES-256-GCM implementation extending AEncryptionProvider
						tr
							td
								NuxtLink(to="/providers/classes/CWebCryptoAESCBCProvider") CWebCryptoAESCBCProvider
							td Class
							td Authenticated AES-CBC-256 + HMAC-SHA-256 cipher extending AEncryptionProvider
						tr
							td
								NuxtLink(to="/providers/classes/CRSAEncryptionProvider") CRSAEncryptionProvider
							td Class
							td Asymmetric RSA-OAEP-4096 + AES-GCM-256 hybrid cipher extending AEncryptionProvider
						tr
							td
								NuxtLink(to="/providers/classes/CECDHEncryptionProvider") CECDHEncryptionProvider
							td Class
							td Elliptic Curve Diffie-Hellman (ECDH) forward-secure cipher extending AEncryptionProvider
						tr
							td
								NuxtLink(to="/providers/classes/CNodeCryptoEncryptionProvider") CNodeCryptoEncryptionProvider
							td Class
							td Server-side synchronous AES-GCM-256 cipher extending AEncryptionProvider
						tr
							td
								NuxtLink(to="/providers/classes/CKeyManager") CKeyManager
							td Utility
							td Static key lifecycle management, wrapping, and KDF derivation
						tr
							td
								NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptionProvider
							td Interface
							td Interface implemented by AEncryptionProvider
						tr
							td
								NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") IProviderEncryptionOptions
							td Interface

							td Configuration options accepted by providers
						tr
							td
								NuxtLink(to="/providers/classes/ADataProvider") ADataProvider
							td Base Class
							td Base class for flat and tree structured data providers
						tr
							td
								NuxtLink(to="/providers/classes/ACacheProvider") ACacheProvider
							td Base Class
							td Base class for client and server cache providers
						tr
							td
								NuxtLink(to="/providers/request/request-provider") RequestProvider
							td Class
							td HTTP engine supporting encryption pipeline
						tr
							td
								NuxtLink(to="/providers/request/encryption") Payload Encryption Guide
							td Guide
							td Architecture overview and interactive demo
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
