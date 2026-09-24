<template lang="pug">
h1 IKeyPair Interface
p.api-description Public and private key pair container for asymmetric and hybrid encryption providers in Katlux (#[NuxtLink(to="/providers/classes/CRSAEncryptionProvider") CRSAEncryptionProvider] and #[NuxtLink(to="/providers/classes/CECDHEncryptionProvider") CECDHEncryptionProvider]).

p
	NuxtLink(to="/providers/classes/CRSAEncryptionProvider") 🔐 CRSAEncryptionProvider
	|  · 
	NuxtLink(to="/providers/classes/CECDHEncryptionProvider") 🔐 CECDHEncryptionProvider
	|  · 
	NuxtLink(to="/providers/classes/CKeyManager") 🧰 CKeyManager

KTabs
	KTabItem(title="Interface Definition" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) TypeScript Definition
					pre.code-preview.
						export interface IKeyPair {
						    publicKey: CryptoKey
						    privateKey: CryptoKey
						}
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import type { IKeyPair } from '@katlux/providers'
						import { CKeyManager, CRSAEncryptionProvider, CECDHEncryptionProvider } from '@katlux/providers'

						// Generated via CKeyManager
						const rsaPair: IKeyPair = await CKeyManager.generateRSAKeyPair(4096)
						const ecdhPair: IKeyPair = await CKeyManager.generateECDHKeyPair('P-256')

						// Used directly in provider constructors
						const rsaCipher = new CRSAEncryptionProvider(rsaPair.publicKey, rsaPair.privateKey)
						const ecdhCipher = new CECDHEncryptionProvider(ecdhPair.publicKey, ecdhPair.privateKey)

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
							td publicKey
							td
								code CryptoKey
							td The public key instance used for encryption, key agreement, or key wrapping operations. Safe to share or export via JWK.
						tr
							td privateKey
							td
								code CryptoKey
							td The private key instance used for decryption or shared secret derivation. Must be kept strictly confidential.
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
