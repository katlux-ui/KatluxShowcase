<template lang="pug">
h1 IBatchLoadedEvent Interface
p.api-description The event payload delivered to the #[code onBatchLoaded] callback whenever a sequential background batch is fetched, decrypted, and ingested into provider memory.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) onBatchLoaded Event Listener
					p Register a callback in #[code IDataProviderOptions] to react to each ingested batch slice in real time.
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import { CAPIFlatClientDataProvider } from '@katlux/providers'
						import type { IBatchLoadedEvent } from '@katlux/providers'

						interface IUser {
						    id: number
						    name: string
						    email: string
						}

						const provider = new CAPIFlatClientDataProvider&lt;IUser&gt;({
						    pageSize: 10,
						    batchSize: 50,
						    onBatchLoaded: (event: IBatchLoadedEvent&lt;IUser&gt;) => {
						        console.log(`Ingested Batch #${event.pageNumber}`)
						        console.log(`Received ${event.rows.length} rows in this batch`)
						        console.log(`Overall progress: ${event.totalLoaded} / ${event.rowCount} rows`)
						    }
						})

						provider.setAPIUrl('/api/users')
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Properties
				p.api-description Detailed breakdown of the event payload fields.
				table.api-table
					thead
						tr
							th Property
							th Type
							th Description
					tbody
						tr
							td pageNumber
							td number
							td The 1-based batch / page sequence number fetched from the server.
						tr
							td rows
							td TRow[]
							td The array of records ingested during this batch turn.
						tr
							td totalLoaded
							td number
							td Cumulative count of rows currently stored in memory (#[code allData.length]).
						tr
							td rowCount
							td number
							td Total expected record count reported by the server.
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
