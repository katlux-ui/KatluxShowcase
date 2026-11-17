<template lang="pug">
.page-container
	h1 TreeView
	p.api-description Use the KTreeView component to display hierarchical data in a rich, multi-column grid layout with filtering, sorting, and row/bulk actions.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		TreeViewCrudAndVirtualExamples(v-model:nameFilter1="nameFilter1")

		ShowcaseViewer(title="5. Zero-Trust Encrypted TreeView (Client-Side Field Encryption)")
			template(#showcase)
				p.description Demonstrates a multi-column hierarchical grid powered by #[code CTreeClientDataProvider] with client-side AES-GCM field encryption. Sensitive organizational columns (Security Lead, Clearance Code, Operating Budget) remain encrypted at rest in #[code allData], while #[code KTreeView] seamlessly renders decrypted column values as nodes expand.
				KGrid(direction="column" gap="16px")
					DemoCryptoNotice
					.encryption-status-card
						.status-header
							KIcon(iconname="lock" :width="18" :height="18")
							strong Zero-Trust Hierarchical Grid Security Console
						.status-badges
							span.badge.badge-encrypted Total Hierarchy Entities: {{ encryptedTreeViewNodes.length }} (Encrypted)
							span.badge.badge-decrypted Active Visible Nodes: {{ encryptedTreeViewModelProvider.allVisibleRows?.length || 0 }} (Decrypted)
							span.badge.badge-info Algorithm: AES-GCM (Hardware Accelerated)
						.inspector-grid
							.inspector-box
								.inspector-title
									span Inactive In-Memory Entity (from #[code allData])
									span.status-tag.tag-encrypted AES-GCM Ciphertext
								pre.inspector-code {{ sampleEncryptedTreeViewNode }}
							.inspector-box
								.inspector-title
									span Active Visible Entity (Rendered by #[code KTreeView])
									span.status-tag.tag-decrypted Decrypted Plaintext
								pre.inspector-code {{ sampleDecryptedTreeViewNode }}
					KTreeView(
						:dataProvider="encryptedTreeViewModelProvider"
						:columns="encryptedTreeViewColumns"
						:treeColumnIndex="0"
					)
			template(#code)
				CodeBlock
					pre(v-pre).
						// 1. Initialize tree data provider with AES-GCM field encryption
						const treeProvider = new CTreeClientDataProvider({
						  idKey: 'id',
						  parentKey: 'parentId',
						  expandedByDefault: true,
						  encryption: {
						    enabled: true,
						    key: () => useAuth().getSessionKey(), // Obtain dynamically per session (never store in runtimeConfig.public)
						    fields: ['securityLead', 'clearanceCode', 'budget']
						  }
						})

						// 2. Ingest hierarchical corporate entities
						await treeProvider.setData(classifiedDivisions)

						// 3. KTreeView is completely encryption-agnostic
						KTreeView(
						  :dataProvider="treeProvider"
						  :columns="[
						    { field: 'entity', header: 'Division / Unit' },
						    { field: 'securityLead', header: 'Lead Officer' },
						    { field: 'clearanceCode', header: 'Clearance Code' },
						    { field: 'budget', header: 'Allocated Budget' }
						  ]"
						  :treeColumnIndex="0"
						)

	KTabItem(title="API Reference")
		TreeViewApiReferenceTab
</template>

<script lang="ts" setup>
import { CTreeClientDataProvider } from '@katlux/providers'
import { ref, onMounted } from 'vue'
import { useDemoCrypto } from '~/composables/useDemoCrypto'
import { ENCRYPTED_TREEVIEW_COLUMNS, ENCRYPTED_TREEVIEW_NODES } from '~/data/treeViewExamples'
import TreeViewCrudAndVirtualExamples from '~/components/examples/treeview/TreeViewCrudAndVirtualExamples.vue'
import TreeViewApiReferenceTab from '~/components/examples/treeview/TreeViewApiReferenceTab.vue'

const { getClientKey } = useDemoCrypto()
const nameFilter1 = ref('')

const encryptedTreeViewColumns = ENCRYPTED_TREEVIEW_COLUMNS
const encryptedTreeViewNodes = ENCRYPTED_TREEVIEW_NODES

const encryptedTreeViewModelProvider = new CTreeClientDataProvider({
	idKey: 'id',
	parentKey: 'parentId',
	expandedByDefault: true,
	encryption: {
		enabled: true,
		key: () => getClientKey(),
		fields: ['securityLead', 'clearanceCode', 'budget']
	}
})

const sampleEncryptedTreeViewNode = ref('Encrypting hierarchical corporate entities...')
const sampleDecryptedTreeViewNode = ref('Decrypting visible tree grid slice...')

const syncTreeViewEncryptionInspector = () => {
	const inactive = encryptedTreeViewModelProvider.allData?.[2]
	if (inactive) {
		sampleEncryptedTreeViewNode.value = JSON.stringify({
			id: (inactive as any).id,
			entity: (inactive as any).entity,
			securityLead: (inactive as any).securityLead,
			clearanceCode: (inactive as any).clearanceCode,
			budget: (inactive as any).budget
		}, null, 2)
	}
	const active = (encryptedTreeViewModelProvider as any).allVisibleRows?.[0] || encryptedTreeViewModelProvider.pageData?.[0]
	if (active) {
		sampleDecryptedTreeViewNode.value = JSON.stringify({
			id: (active as any).id,
			entity: (active as any).entity,
			securityLead: (active as any).securityLead,
			clearanceCode: (active as any).clearanceCode,
			budget: (active as any).budget
		}, null, 2)
	}
}

encryptedTreeViewModelProvider.subscribe(() => {
	syncTreeViewEncryptionInspector()
})

onMounted(async () => {
	await encryptedTreeViewModelProvider.setData(encryptedTreeViewNodes)
	syncTreeViewEncryptionInspector()
})
</script>

<style lang="scss" scoped>
.description {
	margin-bottom: 12px;
	color: var(--font-color-secondary);
	font-size: 14px;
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
