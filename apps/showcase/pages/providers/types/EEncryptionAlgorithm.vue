<template lang="pug">
h1 EEncryptionAlgorithm Enum
p.api-description Strict runtime enum and TypeScript union (#[code TProviderEncryptionAlgorithm]) of supported cryptographic algorithms for #[NuxtLink(to="/providers/classes/EncryptionProviderFactory") EncryptionProviderFactory] and #[NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") IProviderEncryptionOptions]. Prevents algorithm typos at compile time.

p
	NuxtLink(to="/providers/classes/EncryptionProviderFactory") 🏭 EncryptionProviderFactory
	|  · 
	NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") 📋 IProviderEncryptionOptions
	|  · 
	NuxtLink(to="/providers/request/encryption") 📖 Encryption &amp; SSR Security Guide

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Type-Safe Algorithm Selection
					p Pass #[code EEncryptionAlgorithm.*] to #[code EncryptionProviderFactory.create()] for compile-time validation and automatic provider class inference.
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import { EncryptionProviderFactory, EEncryptionAlgorithm } from '@katlux/providers'

						// Symmetric AES-GCM-256 (use a raw 32-byte Uint8Array/Buffer DEK or unwrapped CryptoKey ADEK)
						const gcm = EncryptionProviderFactory.create({
						    algorithm: EEncryptionAlgorithm.AES_GCM,
						    key: Buffer.from(process.env.DATA_KEY_BASE64!, 'base64')
						})

						// Asymmetric Hybrid RSA-OAEP-4096 + AES-GCM-256
						const rsa = EncryptionProviderFactory.create({
						    algorithm: EEncryptionAlgorithm.RSA_OAEP_4096_AES_GCM_256,
						    recipientPublicKey
						})

						// Asymmetric Hybrid ECDH P-256 + AES-GCM-256
						const ecdh = EncryptionProviderFactory.create({
						    algorithm: EEncryptionAlgorithm.ECDH_P256_AES_GCM_256,
						    recipientPublicKey
						})
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Enum Values
				table.api-table
					thead
						tr
							th Member
							th Value
							th Provider Class
					tbody
						tr
							td AES_GCM / AES_GCM_128 / AES_GCM_256
							td #[code 'AES-GCM'] / #[code 'AES-GCM-128'] / #[code 'AES-GCM-256']
							td #[NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") CWebCryptoEncryptionProvider]
						tr
							td AES_CBC / AES_CBC_128 / AES_CBC_256 / AES_CBC_*_HMAC_SHA256
							td #[code 'AES-CBC'] / #[code 'AES-CBC-256+HMAC-SHA-256']
							td #[NuxtLink(to="/providers/classes/CWebCryptoAESCBCProvider") CWebCryptoAESCBCProvider]
						tr
							td RSA_OAEP / RSA_OAEP_2048 / RSA_OAEP_4096 / RSA_OAEP_*_AES_GCM_*
							td #[code 'RSA-OAEP'] / #[code 'RSA-OAEP-4096+AES-GCM-256']
							td #[NuxtLink(to="/providers/classes/CRSAEncryptionProvider") CRSAEncryptionProvider]
						tr
							td ECDH / ECDH_P256 / ECDH_P384 / ECDH_P521 / ECDH_*_AES_GCM_*
							td #[code 'ECDH'] / #[code 'ECDH-P-256+AES-GCM-256']
							td #[NuxtLink(to="/providers/classes/CECDHEncryptionProvider") CECDHEncryptionProvider]
						tr
							td NODE_CRYPTO
							td #[code 'NODE-CRYPTO']
							td #[NuxtLink(to="/providers/classes/CNodeCryptoEncryptionProvider") CNodeCryptoEncryptionProvider]
						tr
							td AES_CTR / AES_256_CTR
							td #[code 'AES-CTR'] / #[code 'AES-256-CTR']
							td #[code CWebCryptoStreamCipher]
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>

