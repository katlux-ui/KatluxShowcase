<template lang="pug">
ShowcaseViewer
	template(#showcase)
		KGrid(direction="column")
			KPanel
				template(#header) End-to-End Encryption Architecture
				p
					| The Katlux encryption pipeline uses the built-in 
					NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") CWebCryptoEncryptionProvider
					|  (which extends 
					NuxtLink(to="/providers/classes/AEncryptionProvider") AEncryptionProvider
					|  and implements 
					NuxtLink(to="/providers/interfaces/IEncryptionProvider") IEncryptionProvider
					| ) using the standard #[strong Web Crypto API] (#[code crypto.subtle]) to encrypt sensitive payloads on the client before sending them across the network and decrypt incoming ciphertext on the fly.
				p
					b SSR Security Guard (#[code decryptOnSSR: false]): 
					| When disabled during Server-Side Rendering, raw ciphertext is preserved in server memory, logs, and serialized SSR payloads (#[code __NUXT_DATA__]). Decryption is automatically deferred until client-side hydration in the browser.
				p
					b E2EE Threat Model &amp; Multi-User SaaS Scope: 
					| Designed to eliminate risk from catastrophic server-side or database leaks. All GDPR data is stored as ciphertext in the database. Shared access across users in the same tenant is governed by database roles holding encrypted/wrapped keys. Local device protection against trojans/malware is out of scope and remains the endpoint device owner's responsibility.
				p
					b Searchable Encryption &amp; Controlled Leakage: 
					| To filter encrypted fields, use the 
					NuxtLink(to="/providers/encryption/blind-index-search") Multi-KID Blind Index Search
					|  pipeline. In searchable encryption, features (exact blind indexing, trigrams, range buckets) are opt-in toggles with documented cryptographic leakage trade-offs. Client providers never keep bulk decrypted data in RAM—only the visible page slice is decrypted on the fly.
				p
					b Cross-Language Wire-Format Interoperability: 
					| Integrating Katlux encryption with external Python, Go, Rust, Java, or SQL/ETL workers? See the 
					NuxtLink(to="/providers/encryption/wire-format") Cross-Language Wire Format &amp; Interop Specification
					|  for JSON plaintext framing, #[code canonical-field-v1] AAD grammar, the database auto-increment #[code INSERT] pitfall, #[code resolveSalt] unpadded Base64 rules, and #[code lp1] blind-index token generation.
				p
					| Configured via #[NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") IProviderEncryptionOptions] on data providers (such as #[NuxtLink(to="/providers/classes/ADataProvider") ADataProvider] implementations) or directly on #[NuxtLink(to="/providers/request/request-provider") RequestProvider] and #[NuxtLink(to="/providers/interfaces/IRequestOptions") IRequestOptions].

			KPanel
				template(#header) Live Cryptographic Sandbox
				p.security-warning-sandbox
					b ⚠️ Production Security Notice: 
					| Never hardcode master secrets or passphrases in production frontend source code. In production applications, obtain keys dynamically from an authenticated session or secure key agreement.
				KGrid(direction="column")
					KGrid(:columns="2")
						KTextbox(v-model="secretKey" label="Secret Key / Passphrase")
						KTextbox(v-model="sampleData.customer" label="Customer Name")
					KGrid(:columns="2")
						KTextbox(v-model="sampleData.balance" label="Account Balance")
						KTextbox(v-model="sampleData.accountNumber" label="Account Number")

					KGrid(align="center")
						KButton(@click="handleEncrypt" type="primary") Encrypt Payload
						KButton(@click="handleDecrypt" type="default" :disabled="!encryptedEnvelope") Decrypt Payload
						KButton(@click="regenerateKey" type="default") 🔄 Regenerate Ephemeral Key

					KPanel(v-if="encryptedEnvelope")
						template(#header) Encrypted Envelope (Wire Transmission)
						pre.envelope-display {{ JSON.stringify(encryptedEnvelope, null, 2) }}

					KPanel(v-if="decryptedResult")
						template(#header) Decrypted Result (Client Memory)
						pre.envelope-display {{ JSON.stringify(decryptedResult, null, 2) }}

	template(#code)
		p.code-note
			| Standard payload encryption uses 
			NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") CWebCryptoEncryptionProvider
			|  (AES-256-GCM cipher provider extending 
			NuxtLink(to="/providers/classes/AEncryptionProvider") AEncryptionProvider
			| ). Configured via 
			NuxtLink(to="/providers/interfaces/IProviderEncryptionOptions") IProviderEncryptionOptions
			| :
		CodeBlock
			pre.
				import { CAPIFlatClientDataProvider, RequestProvider, CWebCryptoEncryptionProvider } from '@katlux/providers'

				// 1. Data Provider with End-to-End Encryption & SSR Memory Guard
				const customerProvider = new CAPIFlatClientDataProvider({
				    idKey: 'id',
				    apiUrl: '/api/customers',
				    encryption: {
				        enabled: true,
				        key: () => useAuth().getSessionSecret(), // Dynamic async key
				        decryptOnSSR: false                      // Prevents plaintext in server memory
				    }
				})

				// 2. Direct RequestProvider Outbound/Inbound Encryption using CWebCryptoEncryptionProvider
				const requestProvider = new RequestProvider()
				requestProvider.setEncryption({
				    enabled: true,
				    key: () => useAuth().getSessionSecret(), // Obtain dynamically from authenticated session
				    // Custom cipher instance implementing IEncryptionProvider:
				    // customProvider: new CWebCryptoEncryptionProvider('passphrase')
				})

				// Outbound mutations (POST/PUT/PATCH) are automatically encrypted
				await requestProvider.request('/api/customers', {
				    method: 'POST',
				    body: { name: 'Alice Smith', balance: 50000 }
				})
</template>

<script lang="ts" setup>
import { ref, reactive, onMounted } from 'vue'
import { CWebCryptoEncryptionProvider, type IEncryptedPayload } from '@katlux/providers'
import { useDemoCrypto } from '~/composables/useDemoCrypto'

const { createEphemeralKey } = useDemoCrypto()

// Initialize deterministically for SSR/hydration; generate ephemeral key strictly on client mount.
const secretKey = ref('')

onMounted(() => {
	if (!secretKey.value) {
		secretKey.value = createEphemeralKey()
	}
})

const regenerateKey = () => {
	secretKey.value = createEphemeralKey()
	encryptedEnvelope.value = null
	decryptedResult.value = null
}

const sampleData = reactive({
	customer: 'Global Logistics Corp',
	balance: '$2,450,000.00',
	accountNumber: 'ACC-98234-X'
})

const encryptedEnvelope = ref<IEncryptedPayload | null>(null)
const decryptedResult = ref<unknown>(null)

const handleEncrypt = async () => {
	if (!secretKey.value) {
		secretKey.value = createEphemeralKey()
	}
	const cipher = new CWebCryptoEncryptionProvider(secretKey.value)
	encryptedEnvelope.value = await cipher.encrypt({ ...sampleData })
	decryptedResult.value = null
}

const handleDecrypt = async () => {
	if (!encryptedEnvelope.value) return
	const cipher = new CWebCryptoEncryptionProvider(secretKey.value)
	decryptedResult.value = await cipher.decrypt(encryptedEnvelope.value)
}
</script>

<style lang="scss" scoped>
.security-warning-sandbox {
	color: var(--yellow-900);
	background: var(--warning-color-light);
	padding: 8px 12px;
	border-radius: var(--border-radius-sm);
	margin-bottom: 12px;
	font-size: 0.9rem;
}
</style>

