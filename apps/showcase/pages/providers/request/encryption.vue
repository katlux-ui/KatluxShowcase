<template lang="pug">
h1 Payload Encryption & SSR Security
p.api-description Native, zero-dependency AES-256-GCM in-flight payload encryption and decryption for zero-trust data storage, client-side protection, and SSR memory guards.

p
	NuxtLink(to="/providers/classes/EncryptionProviderFactory") 🏭 EncryptionProviderFactory
	|  · 
	NuxtLink(to="/providers/types/EEncryptionAlgorithm") 🏷️ EEncryptionAlgorithm
	|  · 
	NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") 🔒 CWebCryptoEncryptionProvider
	|  · 
	NuxtLink(to="/providers/classes/AEncryptionProvider") 🏛️ AEncryptionProvider
	|  · 
	NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") 📋 IProviderEncryptionOptions
	|  · 
	NuxtLink(to="/providers/interfaces/IEncryptionProvider") 🔌 IEncryptionProvider
	|  · 
	NuxtLink(to="/providers/encryption/migration") 🚀 Version Migration Guide

KTabs
	KTabItem(title="Interactive Demo" :isOpen="true")
		EncryptionInteractiveTab
	KTabItem(title="Multi-User Envelope Encryption")
		EncryptionMultiUserTab
	KTabItem(title="Local Providers (Non-API)")
		EncryptionLocalProvidersTab
	KTabItem(title="Field Suitability & Threat Model")
		EncryptionSuitabilityTab
	KTabItem(title="API Reference")
		EncryptionApiReferenceTab
</template>

<script lang="ts" setup>
import EncryptionInteractiveTab from '~/components/examples/providers/EncryptionInteractiveTab.vue'
import EncryptionMultiUserTab from '~/components/examples/providers/EncryptionMultiUserTab.vue'
import EncryptionLocalProvidersTab from '~/components/examples/providers/EncryptionLocalProvidersTab.vue'
import EncryptionSuitabilityTab from '~/components/examples/providers/EncryptionSuitabilityTab.vue'
import EncryptionApiReferenceTab from '~/components/examples/providers/EncryptionApiReferenceTab.vue'

definePageMeta({})
</script>

<style lang="sass">
.envelope-display
	background: var(--bg-surface-secondary, rgba(0, 0, 0, 0.05))
	border: 1px solid var(--border-color, rgba(255, 255, 255, 0.1))
	border-radius: var(--border-radius-m, 6px)
	padding: 12px
	font-family: monospace
	font-size: 0.85rem
	overflow-x: auto
	max-height: 200px
</style>
