<template lang="pug">
h1 IEncryptionProvider Interface
p.api-description The pluggable cipher adapter interface used by the Katlux encryption pipeline. Implement this interface to replace the built-in #[NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") CWebCryptoEncryptionProvider] (AES-256-GCM) with a custom algorithm — HSM-backed encryption, ChaCha20-Poly1305, RSA-OAEP, or a completely custom scheme.

p
	NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") 🔒 CWebCryptoEncryptionProvider (Built-in)
	|  · 
	NuxtLink(to="/providers/classes/AEncryptionProvider") 🏛️ AEncryptionProvider (Base Class)
	|  · 
	NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") 📋 IProviderEncryptionOptions
	|  · 
	NuxtLink(to="/providers/request/encryption") 📖 Encryption Guide

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Custom Cipher Adapter
					p
						| Implement both #[code encrypt] and #[code decrypt] methods directly, or extend 
						NuxtLink(to="/providers/classes/AEncryptionProvider") AEncryptionProvider
						|  to inherit key-management utilities, then pass the instance via the #[code customProvider] option in 
						NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") IProviderEncryptionOptions
						| :
					pre.code-preview.
						import type { IEncryptionProvider, IEncryptedPayload } from '@katlux/providers'

						class MyHSMEncryptionProvider implements IEncryptionProvider {
						  async encrypt&lt;T = unknown&gt;(data: T): Promise&lt;IEncryptedPayload&gt; {
						    const json = JSON.stringify(data)
						    const { ciphertext, iv } = await callHSMApi('encrypt', json)
						    return { __encrypted: true, ciphertext, iv, alg: 'HSM-AES256' }
						  }

						  async decrypt&lt;T = unknown&gt;(payload: IEncryptedPayload): Promise&lt;T&gt; {
						    const json = await callHSMApi('decrypt', payload.ciphertext, payload.iv)
						    return JSON.parse(json) as T
						  }
						}

						const provider = new CAPIFlatClientDataProvider({
						  encryption: {
						    enabled: true,
						    customProvider: new MyHSMEncryptionProvider()
						  }
						})
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import type { IEncryptionProvider, IEncryptedPayload, IEncryptionContext } from '@katlux/providers'
						import { CAPIFlatClientDataProvider } from '@katlux/providers'

						// Implement the interface
						class MyEncryptionProvider implements IEncryptionProvider {
						    async encrypt&lt;T = unknown&gt;(
						        data: T,
						        context?: IEncryptionContext
						    ): Promise&lt;IEncryptedPayload | T&gt; {
						        // Serialize, encrypt, return envelope
						        const json = JSON.stringify(data)
						        const { ciphertext, iv } = await myEncryptFn(json)
						        return { __encrypted: true, ciphertext, iv, alg: 'MY-ALGO' }
						    }

						    async decrypt&lt;T = unknown&gt;(
						        payload: IEncryptedPayload | T,
						        context?: IEncryptionContext
						    ): Promise&lt;T&gt; {
						        if (!payload || typeof payload !== 'object' || !('__encrypted' in payload)) return payload as T
						        const envelope = payload as IEncryptedPayload
						        const json = await myDecryptFn(envelope.ciphertext, envelope.iv)
						        return JSON.parse(json) as T
						    }
						}

						// Inject via customProvider
						const customerProvider = new CAPIFlatClientDataProvider({
						    idKey: 'id',
						    apiUrl: '/api/customers',
						    encryption: {
						        enabled: true,
						        customProvider: new MyEncryptionProvider()
						    }
						})

	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) IEncryptionProvider Methods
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
									| &lt;T = unknown&gt;(data: T, context?: 
									NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptionContext
									| ) =&gt; Promise&lt;
									NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptedPayload
									|  | T&gt;
							td Encrypts the given data. Must return an #[code IEncryptedPayload] envelope object when encryption is active.
						tr
							td decrypt
							td
								code
									| &lt;T = unknown&gt;(payload: 
									NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptedPayload
									|  | T, context?: 
									NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptionContext
									| ) =&gt; Promise&lt;T&gt;
							td Decrypts the given payload. Should return the original data unchanged if the payload is not an encrypted envelope (#[code __encrypted !== true]).
						tr
							td warmupKey
							td
								code (context?: IEncryptionContext) =&gt; Promise&lt;void&gt;
							td Optional method to pre-derive and cache native CryptoKeys ahead of high-frequency encryption operations.

			KPanel
				template(#header) IEncryptionContext Properties
				p.api-description Optional context object passed by the pipeline to both #[code encrypt] and #[code decrypt] to allow context-aware implementations.
				table.api-table
					thead
						tr
							th Property
							th Type
							th Description
					tbody
						tr
							td url
							td string?
							td The API endpoint URL being called.
						tr
							td method
							td string?
							td HTTP method (e.g. 'POST', 'GET').
						tr
							td isServer
							td boolean?
							td Whether the call is executing in an SSR server context.
						tr
							td fields
							td string[]?
							td Field names selected for field-level encryption (from #[code IProviderEncryptionOptions.fields]).
						tr
							td key
							td TKeyProvider?
							td Per-request key override.

			KPanel
				template(#header) IEncryptedPayload Envelope Format
				p.api-description The algorithm-agnostic standard wire format returned by #[code encrypt]. The pipeline uses #[code __encrypted: true] as a sentinel to detect and auto-decrypt inbound payloads.
				CodeBlock(lang="typescript")
					pre.
						interface IEncryptedPayload {
						    __encrypted: true
						    ciphertext: string      // Base64-encoded ciphertext (always present)
						    alg: string             // Algorithm identifier: 'AES-GCM' | 'AES-CBC-256+HMAC-SHA-256' | 'RSA-OAEP-4096+AES-GCM-256' | 'ECDH-P-256+AES-GCM-256'
						    iv?: string             // Base64-encoded initialization vector (symmetric modes)
						    salt?: string           // Base64-encoded KDF salt (PBKDF2 / HKDF)
						    kdf?: string            // Key Derivation strategy: 'PBKDF2' | 'HKDF'
						    iter?: number           // Iteration count for PBKDF2
						    tag?: string            // Explicit authentication tag (AES-CBC + HMAC)
						    wrappedKey?: string     // Base64-encoded RSA-wrapped AES key (RSA hybrid)
						    epk?: JsonWebKey        // Ephemeral public key for key agreement (ECDH)
						}

			KPanel
				template(#header) Related Classes, Interfaces &amp; Links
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
							td Built-in hardware-accelerated AES-256-GCM cipher provider
						tr
							td
								NuxtLink(to="/providers/classes/CWebCryptoAESCBCProvider") CWebCryptoAESCBCProvider
							td Class
							td Authenticated AES-CBC-256 + HMAC-SHA-256 cipher provider
						tr
							td
								NuxtLink(to="/providers/classes/CRSAEncryptionProvider") CRSAEncryptionProvider
							td Class
							td Asymmetric RSA-OAEP + AES-GCM-256 hybrid cipher provider
						tr
							td
								NuxtLink(to="/providers/classes/CECDHEncryptionProvider") CECDHEncryptionProvider
							td Class
							td Elliptic Curve Diffie-Hellman (ECDH) forward-secure cipher provider
						tr
							td
								NuxtLink(to="/providers/classes/CNodeCryptoEncryptionProvider") CNodeCryptoEncryptionProvider
							td Class
							td Server-side synchronous AES-GCM-256 cipher provider for Node.js
						tr
							td
								NuxtLink(to="/providers/classes/CKeyManager") CKeyManager
							td Utility
							td Static key lifecycle management, wrapping, and KDF derivation
						tr
							td
								NuxtLink(to="/providers/classes/AEncryptionProvider") AEncryptionProvider
							td Abstract Class
							td Foundational base class implementing IEncryptionProvider
						tr
							td
								NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") IProviderEncryptionOptions
							td Interface

							td Full encryption configuration options schema
						tr
							td
								NuxtLink(to="/providers/request/request-provider") RequestProvider
							td Class
							td HTTP client engine supporting custom cipher providers
						tr
							td
								NuxtLink(to="/providers/interfaces/IRequestOptions") IRequestOptions
							td Interface
							td Per-request options configuration
						tr
							td
								NuxtLink(to="/providers/request/encryption") Encryption Guide
							td Guide
							td Interactive demo &amp; SSR security walkthrough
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
