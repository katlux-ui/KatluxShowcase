<template lang="pug">
h1 IBatchProgress Interface
p.api-description Real-time progress telemetry representing sequential background batch ingestion in Katlux DataProviders (e.g. #[code CAPIFlatClientDataProvider], #[code CFlatClientDataProvider]).

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Progress Indicator Example
					p Monitor background batch streaming progress on the data provider instance.
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import { CAPIFlatClientDataProvider } from '@katlux/providers'
						import type { IBatchProgress } from '@katlux/providers'

						const provider = new CAPIFlatClientDataProvider({
						    pageSize: 10,
						    batchSize: 50,
						    onBatchLoaded: (event) => {
						        const progress: IBatchProgress | undefined = provider.batchProgress
						        if (progress) {
						            console.log(`Progress: ${progress.loaded} / ${progress.total} (${progress.percent}%)`)
						        }
						    }
						})

						provider.setAPIUrl('/api/users')
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Properties
				p.api-description The telemetry object available via #[code provider.batchProgress] while #[code isBatchLoading] is active.
				table.api-table
					thead
						tr
							th Property
							th Type
							th Description
					tbody
						tr
							td loaded
							td number
							td Cumulative number of records fetched or ingested so far (continues tracking cumulative progress even when #[code maxCachedBatches] evicts older batches from #[code allData]).
						tr
							td total
							td number
							td Expected total row count reported by the server or initial dataset.
						tr
							td percent
							td number
							td Integer completion percentage from 0 to 100 (#[code Math.round((loaded / total) * 100)]).
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
