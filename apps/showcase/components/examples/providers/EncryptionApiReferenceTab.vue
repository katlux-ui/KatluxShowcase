<template lang="pug">
KGrid(direction="column")
	KPanel
		template(#header) IProviderEncryptionOptions
		p.api-description
			| Configuration parameters supported by 
			NuxtLink(to="/providers/request/request-provider") RequestProvider
			| , 
			NuxtLink(to="/providers/data/flat-api-client-side") CAPIFlatClientDataProvider
			| , and 
			NuxtLink(to="/providers/data/tree-api-client-side") CAPITreeClientDataProvider
			| .
			br
			NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") View dedicated IProviderEncryptionOptions reference page →
		table.api-table
			thead
				tr
					th Option
					th Type
					th Default
					th Description
			tbody
				tr
					td enabled
					td boolean
					td false
					td Toggles payload encryption on or off.
				tr
					td key
					td string | CryptoKey | (() =&gt; Promise&lt;string | CryptoKey&gt;)
					td undefined
					td Secret key string, native CryptoKey instance, or async callback returning the decryption key.
				tr
					td decryptOnSSR
					td boolean
					td false
					td
						| When false, server never decrypts ciphertext into Node.js memory or SSR transfer payloads. Decryption executes during client-side hydration.
				tr
					td fields
					td string[]
					td undefined
					td Optional list of field names. When specified, only these properties are encrypted/decrypted, leaving metadata in plaintext.
				tr
					td decryptedCache
					td boolean
					td false
					td
						| Enables an in-memory decrypted row cache on client-side data providers (#[code CFlatClientDataProvider], #[code CTreeClientDataProvider]) to evaluate local filters without a blind index.
				tr
					td searchIndex
					td boolean
					td false
					td Enables HMAC-SHA256 blind indexing and trigram substring search over encrypted fields via #[code CSearchIndex], keeping dataset encrypted at rest.
				tr
					td kdf
					td 'none' | 'pbkdf2' | 'hkdf'
					td 'pbkdf2'
					td Key derivation strategy. Use #[code pbkdf2] for human passphrases or #[code hkdf] for high-entropy server/machine keys.
				tr
					td kdfIterations
					td number
					td 600,000
					td
						| PBKDF2 iteration count for cipher and #[code CSearchIndex] blind-index key derivation (default #[code 600,000] for browser E2EE and standard servers, enforced #[code [1,000, maxAllowedIterations (1,000,000)]]).
						br
						strong 💡 Edge / Serverless Recommendation (No Hardcoded Limit): 
						| There is no hardcoded edge cap in #[code @katlux/providers]. When targeting capped edge runtimes (such as Cloudflare Workers at #[code 100,000] iterations), we recommend #[code kdf: 'hkdf'] (for high-entropy secrets) or #[code kdfIterations: 100_000]; otherwise use #[code 600,000] or whatever your server/serverless environment supports.
				tr
					td algorithm
					td 'AES-GCM' | string
					td 'AES-GCM'
					td Cryptographic cipher algorithm identifier.
				tr
					td customProvider
					td
						NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptionProvider
					td undefined
					td
						| Pluggable custom cipher adapter implementing #[NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptionProvider] or extending #[NuxtLink(to="/providers/classes/AEncryptionProvider") AEncryptionProvider].

	KPanel
		template(#header) Encrypted Envelope Format
		p.api-description Standard JSON envelope structure exchanged across APIs (retains metadata required for cross-version decryption and migration):
		pre.code-preview.
			interface IEncryptedPayload {
			    __encrypted: true
			    ciphertext: string // Base64 ciphertext
			    iv?: string        // Base64 initialization vector (12 bytes for AES-GCM)
			    alg: 'AES-GCM' | 'AES-CBC-256+HMAC-SHA-256' | 'RSA-OAEP-4096+AES-GCM-256' | 'ECDH-P-256+AES-GCM-256'
			    kid?: string       // Key identifier for multi-key rotation
			    kdf?: 'PBKDF2' | 'HKDF'
			    iter?: number      // PBKDF2 iteration count (default: 600,000)
			    salt?: string      // Base64 KDF salt
			    aad?: boolean      // True when AEAD Additional Data is bound
			    aadScheme?: 'canonical-field-v1' | 'request-context-v1' | 'explicit'
			}

	KPanel
		template(#header) Alpha Format Evolution &amp; Migration Policy
		p
			| Katlux encryption formats are #[strong not frozen during @alpha] and may evolve across alpha releases.
			| Releases that change envelope fields, KDF defaults, AAD binding, or blind-index framing are flagged with #[code [Encryption Format]] in #[code CHANGELOG.md] and ship with a documented, tested migration path via #[code reencryptDataset] / #[code reencryptBatch].
		p
			NuxtLink(to="/providers/encryption/migration") 📖 Read the Migrating Encrypted Data Between Katlux Versions Guide →

	KPanel
		template(#header) Algorithm Selection Guide
		table.api-table
			thead
				tr
					th Scenario
					th Recommended Provider
					th Strategy &amp; Security Notes
			tbody
				tr
					td General client-side &amp; GDPR PII protection
					td
						NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") CWebCryptoEncryptionProvider
					td AES-GCM-256 (Hardware-accelerated native AEAD)
				tr
					td Human-typed passphrases
					td
						NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") CWebCryptoEncryptionProvider
					td AES-GCM-256 + #[code kdf: 'pbkdf2'] (600,000 rounds default against brute-force)
				tr
					td Machine / Database UUID keys
					td
						NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") CWebCryptoEncryptionProvider
					td AES-GCM-256 + #[code kdf: 'hkdf'] (High-throughput key expansion)
				tr
					td Multi-user role sharing (Account Key wrapping)
					td
						NuxtLink(to="/providers/classes/CECDHEncryptionProvider") CECDHEncryptionProvider
					td ECDH P-256 + HKDF + AES-GCM (Sender-ephemeral Account Key wrapping)
				tr
					td Asymmetric single-recipient encryption
					td
						NuxtLink(to="/providers/classes/CRSAEncryptionProvider") CRSAEncryptionProvider
					td RSA-OAEP-4096 + AES-GCM hybrid scheme
				tr
					td Cloudflare Workers &amp; V8 edge runtimes (#[code workerd])
					td
						NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") CWebCryptoEncryptionProvider
					td Native Web Crypto (#[code crypto.subtle]); keep #[code decryptOnSSR: false] with zero Worker DEKs for zero-knowledge E2EE, or run lazily inside request handlers (never global scope)
				tr
					td Node.js server routes &amp; sync tasks
					td
						NuxtLink(to="/providers/classes/CNodeCryptoEncryptionProvider") CNodeCryptoEncryptionProvider
					td Synchronous AES-GCM via #[code node:crypto] (Node.js runtimes only; 100% envelope-interoperable with WebCrypto)
				tr
					td Legacy systems requiring CBC mode
					td
						NuxtLink(to="/providers/classes/CWebCryptoAESCBCProvider") CWebCryptoAESCBCProvider
					td AES-CBC-256 + HMAC-SHA-256 (Encrypt-then-MAC)

	KPanel
		template(#header) Key Lifecycle Toolbox
		p
			| Use #[NuxtLink(to="/providers/classes/CKeyManager") CKeyManager] for key generation, JWK import/export, key wrapping (AES-KW / RSA-OAEP), and standard Key Derivation Functions (PBKDF2 / HKDF).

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
					td Native hardware-accelerated AES-256-GCM cipher provider.
				tr
					td
						NuxtLink(to="/providers/classes/CWebCryptoAESCBCProvider") CWebCryptoAESCBCProvider
					td Class
					td Authenticated AES-CBC-256 + HMAC-SHA-256 cipher provider.
				tr
					td
						NuxtLink(to="/providers/classes/CRSAEncryptionProvider") CRSAEncryptionProvider
					td Class
					td Asymmetric RSA-OAEP-4096 + AES-GCM hybrid cipher provider.
				tr
					td
						NuxtLink(to="/providers/classes/CECDHEncryptionProvider") CECDHEncryptionProvider
					td Class
					td Elliptic Curve Diffie-Hellman (ECDH) forward-secure cipher provider.
				tr
					td
						NuxtLink(to="/providers/classes/CNodeCryptoEncryptionProvider") CNodeCryptoEncryptionProvider
					td Class
					td Server-side synchronous AES-GCM-256 cipher provider for Node.js.
				tr
					td
						NuxtLink(to="/providers/classes/CKeyManager") CKeyManager
					td Utility
					td Static key lifecycle management, wrapping, and KDF derivation.
				tr
					td
						NuxtLink(to="/providers/classes/AEncryptionProvider") AEncryptionProvider
					td Abstract Class
					td Foundational base class managing key state for custom encryption providers.
				tr
					td
						NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") IProviderEncryptionOptions
					td Interface
					td Full configuration schema reference for data and request provider encryption.
				tr
					td
						NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptionProvider
					td Interface
					td Pluggable cipher adapter interface for custom encryption algorithms.
				tr
					td
						NuxtLink(to="/providers/interfaces/IKeyPair") IKeyPair
					td Interface
					td Key pair container for asymmetric / hybrid providers.
				tr
					td
						NuxtLink(to="/providers/interfaces/IKDFOptions") IKDFOptions
					td Interface
					td Configuration options for PBKDF2 and HKDF derivation.
				tr
					td
						NuxtLink(to="/providers/request/request-provider") RequestProvider
					td Class
					td Core HTTP client engine supporting transparent payload encryption.
				tr
					td
						NuxtLink(to="/providers/interfaces/IRequestOptions") IRequestOptions
					td Interface
					td Request options reference including per-call encryption overrides.
</template>

