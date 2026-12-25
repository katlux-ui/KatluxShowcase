<template lang="pug">
h1 Composite Input
p.api-description The KCompositeInput component combines a selection combobox with various input types, ideal for multi-language fields, contact information, or cascading selections. Each selection item can define its own input component type and configuration. Needs a #[NuxtLink(to="/providers") DataProvider] instance to supply the selection options.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		KGrid(direction="column" gap="2rem")
			CompositeInputExamplesSection

			//- Zero-Trust Encrypted Credentials Selection
			ShowcaseViewer(title="Zero-Trust Encrypted Credentials Selection")
				template(#showcase)
					p.mb-2.text-sm.text-neutral-600
						| Demonstrates choosing payment/vault channels from a client data provider where account numbers and sensitive codes are stored encrypted with AES-GCM in memory. The #[code KCompositeInput] adapts its input component dynamically per selection while remaining completely encryption-agnostic.
					KGrid(direction="column" gap="16px")
						DemoCryptoNotice
						.encryption-status-card
							.status-header
								KIcon(iconname="lock" :width="18" :height="18")
								strong Zero-Trust In-Memory Security Console
							.status-badges
								span.badge.badge-encrypted In-Memory Channels: {{ encryptedVaultChannels.length }} (Encrypted)
								span.badge.badge-decrypted Active Channel: {{ encryptedChannelSelection }}
								span.badge.badge-info Algorithm: AES-GCM (Hardware Accelerated)
							.inspector-grid
								.inspector-box
									.inspector-title
										span Inactive Channel Memory (from #[code allData])
										span.status-tag.tag-encrypted AES-GCM Ciphertext
									pre.inspector-code(tabindex="0") {{ sampleEncryptedCompositeRow }}
								.inspector-box
									.inspector-title
										span Active Channel Option (Decrypted for #[code KCompositeInput])
										span.status-tag.tag-decrypted Decrypted Plaintext
									pre.inspector-code(tabindex="0") {{ sampleDecryptedCompositeRow }}
						KCompositeInput(
							label="Secure Account Channel"
							v-model:selectionValue="encryptedChannelSelection"
							v-model:inputValue="encryptedChannelInput"
							v-model:modelValue="encryptedChannelData"
							:dataProvider="encryptedCompositeProvider"
							labelField="label"
							valueField="code"
							placeholder="Channel"
							showClear
						)
						.mt-2.p-3.bg-neutral-100.rounded.border
							h4.text-xs.font-bold.mb-1 modelValue collection:
							pre.json-preview.overflow-x-auto {{ encryptedChannelData }}
				template(#code)
					CodeBlock
						pre(v-pre).
							// 1. Configure data provider with AES-GCM encryption
							const secureProvider = new CFlatClientDataProvider({
							  encryption: {
							    enabled: true,
							    key: () => useAuth().getSessionKey(), // Obtain dynamically per session (never store in runtimeConfig.public)
							    fields: ['secretIdentifier', 'label']
							  }
							})
							await secureProvider.setData([
							  { label: 'Corporate Vault', code: 'vault', secretIdentifier: 'VAULT-SEC-991', inputConfig: { type: 'textbox' } },
							  { label: 'SWIFT Account', code: 'swift', secretIdentifier: 'SWIFT-SEC-440', inputConfig: { type: 'maskedtextbox', mask: 'AAAA BB CC DDD' } }
							])

							// 2. KCompositeInput is completely encryption-agnostic
							KCompositeInput(
							  v-model:selectionValue="channel"
							  v-model:inputValue="val"
							  v-model:modelValue="payload"
							  :dataProvider="secureProvider"
							  labelField="label"
							  valueField="code"
							)

	KTabItem(title="API Reference")
		CompositeInputApiReferenceTab
</template>

<script lang="ts" setup>
import { ref, onMounted } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
import type { ICompositeItem } from '@katlux/toolkit/types'
import { useDemoCrypto } from '~/composables/useDemoCrypto'
import { ENCRYPTED_VAULT_CHANNELS } from '~/data/compositeInputExamples'
import CompositeInputExamplesSection from '~/components/examples/composite-input/CompositeInputExamplesSection.vue'
import CompositeInputApiReferenceTab from '~/components/examples/composite-input/CompositeInputApiReferenceTab.vue'

const { getClientKey } = useDemoCrypto()

const encryptedVaultChannels = ENCRYPTED_VAULT_CHANNELS

const encryptedCompositeProvider = new CFlatClientDataProvider({
	idKey: 'code',
	encryption: {
		enabled: true,
		key: () => getClientKey(),
		fields: ['secretIdentifier', 'label']
	}
})

const encryptedChannelSelection = ref('vault')
const encryptedChannelInput = ref('AUTH-TOK-99812')
const encryptedChannelData = ref<ICompositeItem[]>([{ selection: 'vault', value: 'AUTH-TOK-99812' }])
const sampleEncryptedCompositeRow = ref('Encrypting in-memory channels...')
const sampleDecryptedCompositeRow = ref('Decrypting active channel...')

const syncCompositeEncryptionInspector = () => {
	const inactive = encryptedCompositeProvider.allData?.[1]
	if (inactive) {
		sampleEncryptedCompositeRow.value = JSON.stringify({
			code: inactive.code,
			label: inactive.label,
			secretIdentifier: inactive.secretIdentifier
		}, null, 2)
	}
	const active = encryptedCompositeProvider.pageData?.[0]
	if (active) {
		sampleDecryptedCompositeRow.value = JSON.stringify({
			code: active.code,
			label: active.label,
			secretIdentifier: active.secretIdentifier
		}, null, 2)
	}
}

encryptedCompositeProvider.subscribe(() => {
	syncCompositeEncryptionInspector()
})

onMounted(async () => {
	await encryptedCompositeProvider.setData(encryptedVaultChannels)
	syncCompositeEncryptionInspector()
})
</script>

<style lang="scss" scoped>
.json-preview {
	font-size: 10px;
}

.encryption-status-card {
	background: var(--surface-card, #ffffff);
	border: 1px solid var(--border-color-default, #e2e8f0);
	border-radius: var(--border-radius-lg, 12px);
	padding: 16px 20px;
	margin-bottom: 8px;
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
}
.status-header {
	display: flex;
	align-items: center;
	gap: 8px;
	color: var(--font-color-primary, #0f172a);
	font-size: 15px;
}
.status-badges {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
	margin: 12px 0 16px;
}
.badge {
	padding: 4px 10px;
	border-radius: 9999px;
	font-size: 12px;
	font-weight: 600;
	&.badge-encrypted {
		background: rgba(239, 68, 68, 0.12);
		color: #dc2626;
		border: 1px solid rgba(239, 68, 68, 0.25);
	}
	&.badge-decrypted {
		background: rgba(16, 185, 129, 0.12);
		color: #059669;
		border: 1px solid rgba(16, 185, 129, 0.25);
	}
	&.badge-info {
		background: rgba(59, 130, 246, 0.12);
		color: #2563eb;
		border: 1px solid rgba(59, 130, 246, 0.25);
	}
}
.inspector-grid {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
	gap: 16px;
}
.inspector-box {
	background: #0f172a;
	border: 1px solid #1e293b;
	border-radius: 8px;
	padding: 12px 14px;
}
.inspector-title {
	display: flex;
	justify-content: space-between;
	align-items: center;
	font-size: 11px;
	font-weight: 600;
	color: #94a3b8;
	margin-bottom: 8px;
	code {
		background: #1e293b;
		color: #38bdf8;
		padding: 1px 4px;
		border-radius: 4px;
	}
}
.status-tag {
	font-size: 10px;
	font-weight: 700;
	padding: 2px 6px;
	border-radius: 4px;
	text-transform: uppercase;
	letter-spacing: 0.5px;
	&.tag-encrypted {
		background: #7f1d1d;
		color: #fca5a5;
	}
	&.tag-decrypted {
		background: #064e3b;
		color: #6ee7b7;
	}
}
.inspector-code {
	margin: 0;
	font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
	font-size: 11px;
	line-height: 1.45;
	background: #090d16 !important;
	color: #f1f5f9 !important;
	border: 1px solid #1e293b;
	border-radius: 6px;
	padding: 10px 12px;
	max-height: 160px;
	overflow-y: auto;
	white-space: pre-wrap;
	word-break: break-all;
}
</style>
