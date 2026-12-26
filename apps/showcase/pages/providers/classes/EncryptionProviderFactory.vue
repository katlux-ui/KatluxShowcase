<template lang="pug">
h1 EncryptionProviderFactory Class
p.api-description Canonical static factory for creating Katlux encryption providers with strict compile-time #[NuxtLink(to="/providers/types/EEncryptionAlgorithm") EEncryptionAlgorithm] type safety and concrete provider return-type inference. Mirrors #[NuxtLink(to="/providers/cache/custom") CacheProviderFactory] and #[code QueueStorageFactory].

p
	NuxtLink(to="/providers/types/EEncryptionAlgorithm") 🏷️ EEncryptionAlgorithm Enum
	|  · 
	NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") 🔒 CWebCryptoEncryptionProvider
	|  · 
	NuxtLink(to="/providers/classes/CWebCryptoAESCBCProvider") 🔐 CWebCryptoAESCBCProvider
	|  · 
	NuxtLink(to="/providers/classes/CNodeCryptoEncryptionProvider") ⚡ CNodeCryptoEncryptionProvider
	|  · 
	NuxtLink(to="/providers/classes/CRSAEncryptionProvider") 🔑 CRSAEncryptionProvider
	|  · 
	NuxtLink(to="/providers/classes/CECDHEncryptionProvider") 🤝 CECDHEncryptionProvider
	|  · 
	NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") 📋 IProviderEncryptionOptions

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Unified Type-Safe Factory &amp; Shorthand Constructors
					p
						| Use #[code EncryptionProviderFactory.create({ algorithm: EEncryptionAlgorithm.*, ... })] for strict compile-time algorithm validation and automatic concrete return-type inference, or use the shorthand methods (#[code .aesGcm()], #[code .aesCbc()], #[code .node()], #[code .rsa()], #[code .ecdh()]).
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import { EncryptionProviderFactory, EEncryptionAlgorithm } from '@katlux/providers'

						// 1. Symmetric AES-GCM-256 (returns CWebCryptoEncryptionProvider)
						// Use a raw 32-byte binary DEK (Uint8Array/Buffer) or unwrapped CryptoKey ADEK for row/record encryption
						const gcm = EncryptionProviderFactory.create({
						    algorithm: EEncryptionAlgorithm.AES_GCM,
						    key: Buffer.from(process.env.DATA_KEY_BASE64!, 'base64'),
						    kid: 'tenant-v1'
						})

						// 2. Synchronous Node.js AES-GCM (returns CNodeCryptoEncryptionProvider — encryptSync/decryptSync typed directly)
						const node = EncryptionProviderFactory.create({
						    algorithm: EEncryptionAlgorithm.NODE_CRYPTO,
						    key: Buffer.from(process.env.SERVER_KEY_BASE64!, 'base64'),
						    kid: 'server-v1'
						})
						const syncEnvelope = node.encryptSync({ action: 'AUDIT' })

						// 3. Asymmetric Hybrid RSA-OAEP + AES-GCM (returns CRSAEncryptionProvider)
						const rsa = EncryptionProviderFactory.create({
						    algorithm: EEncryptionAlgorithm.RSA_OAEP_4096_AES_GCM_256,
						    recipientPublicKey: rsaPublicKey
						})

						// 4. Shorthand static factory methods
						const cbc = EncryptionProviderFactory.aesCbc({ key: Buffer.from(process.env.LEGACY_KEY_BASE64!, 'base64'), kid: 'legacy-v1' })
						const ecdh = EncryptionProviderFactory.ecdh({ recipientPublicKey: ecdhPublicKey, curve: 'P-256' })
	KTabItem(title="API Reference")
		KGrid(direction="column")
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
							td create
							td #[code (options?: IProviderEncryptionOptions) => CWebCryptoEncryptionProvider | CWebCryptoAESCBCProvider | CNodeCryptoEncryptionProvider | CRSAEncryptionProvider | CECDHEncryptionProvider]
							td Dispatches on #[code options.algorithm] using strict canonical allow-list matching against #[NuxtLink(to="/providers/types/EEncryptionAlgorithm") EEncryptionAlgorithm] / #[code TProviderEncryptionAlgorithm] identifiers, infers the concrete provider return type, and fails closed with #[code Unsupported algorithm] for unrecognized or non-canonical strings.
						tr
							td aesGcm
							td #[code (options?: IAesGcmProviderCreateOptions) => CWebCryptoEncryptionProvider]
							td Shorthand for creating a #[NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") CWebCryptoEncryptionProvider].
						tr
							td aesCbc
							td #[code (options?: IAesCbcProviderCreateOptions) => CWebCryptoAESCBCProvider]
							td Shorthand for creating a #[NuxtLink(to="/providers/classes/CWebCryptoAESCBCProvider") CWebCryptoAESCBCProvider] (accepts #[NuxtLink(to="/providers/interfaces/ICbcKeyPair") ICbcKeyPair]).
						tr
							td node
							td #[code (options?: INodeCryptoProviderCreateOptions) => CNodeCryptoEncryptionProvider]
							td Shorthand for creating a #[NuxtLink(to="/providers/classes/CNodeCryptoEncryptionProvider") CNodeCryptoEncryptionProvider].
						tr
							td rsa
							td #[code (options?: IRSAProviderCreateOptions) => CRSAEncryptionProvider]
							td Shorthand for creating a #[NuxtLink(to="/providers/classes/CRSAEncryptionProvider") CRSAEncryptionProvider].
						tr
							td ecdh
							td #[code (options?: IECDHProviderCreateOptions) => CECDHEncryptionProvider]
							td Shorthand for creating a #[NuxtLink(to="/providers/classes/CECDHEncryptionProvider") CECDHEncryptionProvider].
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>

