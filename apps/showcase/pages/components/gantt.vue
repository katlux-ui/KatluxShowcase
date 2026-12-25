<template lang="pug">
.page-container
	h1 Gantt Chart
	p.api-description Use the KGantt component to visualize tasks and activities against a time or numeric scale.
		
	KTabs
		KTabItem(title="Examples" :isOpen="true")
			GanttTreeAndVirtualExamples

			ShowcaseViewer(title="Zero-Trust Encrypted Gantt Resources & Timeline")
				template(#showcase)
					p.description Demonstrates an interactive Gantt chart schedule where sensitive resource names, departmental designations, and confidential project budgets are stored strictly encrypted with AES-GCM in #[code allData]. As resources and hierarchical projects are expanded and rendered, the tree data provider lazily decrypts the resource rows on demand. The #[code KGantt] component remains completely encryption-agnostic.
					KGrid(direction="column" gap="16px")
						DemoCryptoNotice
						.encryption-status-card
							.status-header
								KIcon(iconname="lock" :width="18" :height="18")
								strong Zero-Trust Gantt Resource Security Console
							.status-badges
								span.badge.badge-encrypted In-Memory Resources: {{ encryptedGanttResources.length }} (Encrypted)
								span.badge.badge-decrypted Visible Rendered Rows: {{ encryptedGanttProvider.allVisibleRows?.length || 0 }} (Decrypted)
								span.badge.badge-info Algorithm: AES-GCM (Hardware Accelerated)
							.inspector-grid
								.inspector-box
									.inspector-title
										span Inactive In-Memory Resource (from #[code allData])
										span.status-tag.tag-encrypted AES-GCM Ciphertext
									pre.inspector-code(tabindex="0") {{ sampleEncryptedGanttRow }}
								.inspector-box
									.inspector-title
										span Active Visible Resource (Rendered by #[code KGantt])
										span.status-tag.tag-decrypted Decrypted Plaintext
									pre.inspector-code(tabindex="0") {{ sampleDecryptedGanttRow }}
						KGantt(
							ref="encryptedGanttRef"
							:dataProvider="encryptedGanttProvider"
							:columns="encryptedGanttColumns"
							:treeColumnIndex="0"
							v-model:startingPoint="encryptedGanttStartingPoint"
							v-model:endingPoint="encryptedGanttEndingPoint"
							mode="date"
							resourceTypeField="type"
						)
				template(#code)
					CodeBlock
						pre(v-pre).
							// 1. Initialize hierarchical tree data provider with AES-GCM field encryption
							const ganttProvider = new CTreeClientDataProvider({
							  idKey: 'id',
							  parentKey: 'parentId',
							  expandedByDefault: true,
							  encryption: {
							    enabled: true,
							    key: () => useAuth().getSessionKey(), // Obtain dynamically per session (never store in runtimeConfig.public)
							    fields: ['resource', 'department', 'budget']
							  }
							})

							// 2. Ingest defense / classified project schedule
							await ganttProvider.setData(classifiedProjectTimeline)

							// 3. KGantt is completely encryption-agnostic
							KGantt(
							  :dataProvider="ganttProvider"
							  :columns="[
							    { field: 'resource', header: 'Classified Resource' },
							    { field: 'department', header: 'Department' },
							    { field: 'budget', header: 'Milestone Budget' }
							  ]"
							  :treeColumnIndex="0"
							  v-model:startingPoint="start"
							  v-model:endingPoint="end"
							  mode="date"
							)

		KTabItem(title="API Reference")
			GanttApiReferenceTab
</template>

<script lang="ts" setup>
import { ref, onMounted, type ComponentPublicInstance } from 'vue'
import { CTreeClientDataProvider } from '@katlux/providers'
import { useDemoCrypto } from '~/composables/useDemoCrypto'
import { ENCRYPTED_GANTT_RESOURCES } from '~/data/ganttExamples'
import GanttTreeAndVirtualExamples from '~/components/examples/gantt/GanttTreeAndVirtualExamples.vue'
import GanttApiReferenceTab from '~/components/examples/gantt/GanttApiReferenceTab.vue'

const { getClientKey } = useDemoCrypto()

const encryptedGanttColumns = [
	{ field: 'resource', header: 'Classified Resource' },
	{ field: 'department', header: 'Department' },
	{ field: 'budget', header: 'Milestone Budget' }
]

const encryptedGanttStartingPoint = ref('2026-03-01')
const encryptedGanttEndingPoint = ref('2026-03-15')
const encryptedGanttRef = ref<ComponentPublicInstance | null>(null)

const encryptedGanttResources = ENCRYPTED_GANTT_RESOURCES

const encryptedGanttProvider = new CTreeClientDataProvider({
	idKey: 'id',
	parentKey: 'parentId',
	expandedByDefault: true,
	encryption: {
		enabled: true,
		key: () => getClientKey(),
		fields: ['resource', 'department', 'budget']
	}
})

const sampleEncryptedGanttRow = ref('Encrypting in-memory resources...')
const sampleDecryptedGanttRow = ref('Decrypting active timeline resources...')

const syncGanttEncryptionInspector = () => {
	const inactive = encryptedGanttProvider.allData?.[1]
	if (inactive) {
		sampleEncryptedGanttRow.value = JSON.stringify({
			id: inactive.id,
			resource: inactive.resource,
			department: inactive.department,
			budget: inactive.budget
		}, null, 2)
	}
	const active = encryptedGanttProvider.allVisibleRows?.[0] || encryptedGanttProvider.pageData?.[0]
	if (active) {
		sampleDecryptedGanttRow.value = JSON.stringify({
			id: active.id,
			resource: active.resource,
			department: active.department,
			budget: active.budget
		}, null, 2)
	}
}

encryptedGanttProvider.subscribe(() => {
	syncGanttEncryptionInspector()
})

onMounted(async () => {
	await encryptedGanttProvider.setData(encryptedGanttResources)
	syncGanttEncryptionInspector()
})
</script>

<style lang="scss" scoped>
.page-container {
	padding: 2rem;
	display: flex;
	flex-direction: column;
	background: var(--background-color-base);
	color: var(--font-color-primary);

	h1 {
		margin-bottom: 2rem;
		font-weight: 700;
		color: var(--font-color-heading);
	}
}

.description {
	margin-bottom: 1rem;
	color: var(--font-color-secondary);
	font-size: 0.875rem;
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
		background: var(--error-color-light);
		color: var(--red-900);
		border: 1px solid var(--red-300);
	}
	&.badge-decrypted {
		background: var(--success-color-light);
		color: var(--green-900);
		border: 1px solid var(--green-300);
	}
	&.badge-info {
		background: var(--info-color-light);
		color: var(--blue-900);
		border: 1px solid var(--blue-300);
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
