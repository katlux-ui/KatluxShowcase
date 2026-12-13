<template lang="pug">
h1 ICbcKeyPair Interface
p.api-description Pre-derived symmetric key pair container (#[code { encKey: CryptoKey, macKey: CryptoKey }]) for #[NuxtLink(to="/providers/classes/CWebCryptoAESCBCProvider") CWebCryptoAESCBCProvider] Encrypt-then-MAC operations, supporting non-extractable #[code CryptoKey] instances.

p
	NuxtLink(to="/providers/classes/CWebCryptoAESCBCProvider") 🔐 CWebCryptoAESCBCProvider
	|  · 
	NuxtLink(to="/providers/classes/EncryptionProviderFactory") 🏭 EncryptionProviderFactory
	|  · 
	NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") 📋 IProviderEncryptionOptions

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Usage with CWebCryptoAESCBCProvider
					p Pass an #[code ICbcKeyPair] directly to #[code CWebCryptoAESCBCProvider.create()] or #[code EncryptionProviderFactory.aesCbc()].
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import { EncryptionProviderFactory, type ICbcKeyPair } from '@katlux/providers'

						const keyPair: ICbcKeyPair = {
						    encKey: aesCbcCryptoKey, // AES-CBC 256-bit CryptoKey (extractable: false supported)
						    macKey: hmacCryptoKey    // HMAC-SHA-256 CryptoKey
						}

						const cbc = EncryptionProviderFactory.aesCbc({ key: keyPair })
						const envelope = await cbc.encrypt({ sensitive: 'payload' })
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Properties
				table.api-table
					thead
						tr
							th Property
							th Type
							th Description
					tbody
						tr
							td encKey
							td #[code CryptoKey]
							td AES-CBC 256-bit encryption/decryption key.
						tr
							td macKey
							td #[code CryptoKey]
							td HMAC-SHA-256 authentication key for Encrypt-then-MAC tag verification.
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>

