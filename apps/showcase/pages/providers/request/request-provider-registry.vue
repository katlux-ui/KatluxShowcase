<template lang="pug">
h1 Request Provider Registry
p.api-description The RequestProviderRegistry maps active GET RequestProviders and DataProviders to specific resource tags. When mutations complete (or offline queues flush), the registry automatically triggers deduplicated refreshes on all matching GET providers.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KGrid(direction="column" gap="md")
					KPanel
						template(#header) Active Registry Subscriptions ({{ entries.length }})
						p.api-description Providers currently registered to receive automatic refresh signals upon mutation notifications.
						div(v-if="entries.length === 0")
							p.text-muted No active provider registrations. Click "Register Demo Provider" below.
						div(v-else)
							table.api-table
								thead
									tr
										th Entry Index
										th Subscribed Tags
										th Last Refreshed
								tbody
									tr(v-for="(entry, index) in entries" :key="index")
										td Provider {{ index + 1 }}
										td
											span.tag-badge(v-for="tag in entry.tags" :key="tag") {{ tag }}
										td {{ refreshLog[index] || 'Not refreshed yet' }}

					KPanel
						template(#header) Interactive Mutation Triggers
						KGrid(gap="sm" wrap="wrap")
							KButton(type="primary" size="small" @click="registerDemo") Register Demo Provider ('invoices')
							KButton(type="success" size="small" :disabled="entries.length === 0" @click="triggerMutation") Trigger Mutation ('invoices')
							KButton(type="warning" size="small" :disabled="entries.length === 0" @click="clearRegistry") Clear Registry

			template(#code)
				CodeBlock
					pre.
						import { RequestProvider, RequestProviderRegistry } from '@katlux/providers'
						import { useRequestProvider, useUnregisterProvider } from '@katlux/toolkit'

						// 1. Manual registration with RequestProviderRegistry
						const invoiceProvider = new RequestProvider()
						RequestProviderRegistry.register(invoiceProvider, ['invoices', 'customers'])

						// 2. Vue Composable registration (auto-unregisters on unmount)
						// In a Vue component script setup:
						const provider = useRequestProvider(myInvoiceProvider, ['invoices'])

						// 3. Explicit mid-lifecycle unregistration (e.g. keep-alive deactivation)
						onDeactivated(() => useUnregisterProvider(provider))

						// 4. Trigger mutation notification (e.g. after successful POST/PUT/DELETE)
						await RequestProviderRegistry.notifyMutation(['invoices'])
						// → All GET providers registered with 'invoices' tag auto-refresh once!

	KTabItem(title="API Reference")
		KGrid(direction="column" gap="md")
			KPanel
				template(#header) RequestProviderRegistry Static Methods
				table.api-table
					thead
						tr
							th Method
							th Parameters
							th Description
					tbody
						tr
							td register
							td (provider: RequestProvider, tags: string[])
							td Registers a provider instance under the given tag array.
						tr
							td unregister
							td (provider: RequestProvider)
							td Removes a provider instance from the registry.
						tr
							td notifyMutation
							td (tags: string[])
							td Refreshes all GET providers sharing any of the given tags (deduplicated).
						tr
							td refreshByTag
							td (tag: string)
							td Refreshes all GET providers matching the specified tag.
						tr
							td getEntries
							td () => IRegistryEntry[]
							td Returns array of active { provider, tags } registry entries.
						tr
							td clear
							td () => void
							td Removes all entries from the registry.

			KPanel
				template(#header) Vue Composables (@katlux/toolkit)
				table.api-table
					thead
						tr
							th Composable
							th Parameters
							th Description
					tbody
						tr
							td useRequestProvider
							td (provider: RequestProvider | ADataProvider, tags: string[])
							td Registers provider on initialization and automatically unregisters on component onUnmounted.
						tr
							td useUnregisterProvider
							td (provider: RequestProvider | ADataProvider)
							td Explicitly unregisters a provider instance from RequestProviderRegistry.
</template>

<script lang="ts" setup>
import { ref, onMounted } from 'vue'
import { RequestProvider, RequestProviderRegistry } from '@katlux/providers'

const entries    = ref<ReturnType<typeof RequestProviderRegistry.getEntries>>([])
const refreshLog = ref<Record<number, string>>({})

const updateEntries = () => {
	entries.value = RequestProviderRegistry.getEntries()
}

onMounted(() => {
	RequestProviderRegistry.clear()
	updateEntries()
})

const registerDemo = () => {
	const index = entries.value.length
	const provider = new RequestProvider()
	provider.refresh = async (hard?: boolean) => {
		refreshLog.value[index] = `Refreshed at ${new Date().toLocaleTimeString()} (hard=${!!hard})`
	}
	RequestProviderRegistry.register(provider, ['invoices', 'sales'])
	updateEntries()
}

const triggerMutation = async () => {
	await RequestProviderRegistry.notifyMutation(['invoices'])
}

const clearRegistry = () => {
	RequestProviderRegistry.clear()
	refreshLog.value = {}
	updateEntries()
}

definePageMeta({})
</script>

<style lang="scss" scoped>
.tag-badge {
	display: inline-block;
	padding: 0.15rem 0.4rem;
	font-size: 0.75rem;
	border-radius: 4px;
	background: var(--neutral-200, #e5e7eb);
	color: var(--font-color-primary, #111827);
	margin-right: 0.25rem;
}
.text-muted {
	color: var(--font-color-secondary, #6b7280);
	font-size: 0.9rem;
}
</style>
