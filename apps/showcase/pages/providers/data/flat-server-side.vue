<template lang="pug">
h1 Flat ServerSide DataProvider
p.api-description The CFlatServerDataProvider manages server-side structured flat data operations with pagination, sorting, and filtering configurations in mind.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Flat ServerSide DataProvider Details
					p ServerSide DataProviders format requests expected by a backend infrastructure where fetching, pagination, and sorting logic are all handled server-side for massive datasets.
					p 
						b Dependent Providers: 
						| Inherited by 
						NuxtLink(to="/providers/data/flat-api-server-side") Flat API ServerSide DataProvider
			template(#code)
				CodeBlock
					pre.
						import { CFlatServerDataProvider } from '@katlux/providers/data'
						import { RequestProvider } from '@katlux/providers/request'

						const requestProvider = new RequestProvider()

						// Extend to build custom Server APIs
						class CustomServerProvider extends CFlatServerDataProvider {
						    async refresh(hardRefresh: boolean = false) {
						        this.loading.value = true
						        try {
						            // Construct strict URL queries from internal state
						            // Outgoing format constructed: ?pageNumber=1&pageSize=10&sortList=[...]
						            const query = new URLSearchParams({
						                pageNumber: String(this.page.value),
						                pageSize: String(this.pageSize.value),
						                sortList: JSON.stringify(this.sortList.value)
						            })

						            const result = await requestProvider.registerRequest(`/api/my-data?${query}`)

						            // Reconcile response correctly
						            // Expected HTTP JSON response format arriving: { rows: Array&lt;any&gt;, rowCount: number }
						            this.setData(result.rows)
						            this.totalRecords.value = result.rowCount
						        } finally {
						            this.loading.value = false
						        }
						    }
						}

						const provider = new CustomServerProvider()
						await provider.refresh(true)
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header)
					| Constructor Properties (
					NuxtLink(to="/providers/types/IDataProviderOptions") IDataProviderOptions
					| )
				p.api-description Configuration options passed upon initialization.
				table.api-table
					thead
						tr
							th Property
							th Type
							th Default
							th Description
					tbody
						tr
							td pageSize
							td number
							td 10
							td Number of items to track per page
						tr
							td currentPage
							td number
							td 1
							td Initial page index
						tr
							td filter
							td
								NuxtLink(to="/providers/interfaces/IDataFilter") IDataFilter
							td null
							td Initial filter configuration
						tr
							td sortList
							td
								NuxtLink(to="/providers/interfaces/IDataSort") IDataSort
								| []
							td []
							td Initial sorting configuration
						tr
							td SSR
							td boolean
							td false
							td Enables Nuxt useAsyncData integration
						tr
							td urlPageParam
							td string
							td ''
							td URL parameter for page synchronization
						tr
							td deduplicate
							td boolean
							td true
							td Enables request deduplication
			KPanel
				template(#header) Methods & Reactive Properties
				p.api-description Reactive state and methods for server-side processing.
				table.api-table
					thead
						tr
							th Name
							th Type
							th Description
					tbody
						tr
							td currentPage
							td Ref&lt;number&gt;
							td Current active page (triggers reload)
						tr
							td pageSize
							td Ref&lt;number&gt;
							td Number of items per page (triggers reload)
						tr
							td rowCount
							td Ref&lt;number&gt;
							td Total record count reported by the handler
						tr
							td loading
							td Ref&lt;boolean&gt;
							td Reactive loading state
						tr
							td pageData
							td Ref&lt;any[]&gt;
							td Current page results
						tr
							td setPageDataHandler
							td
								| (handler: 
								NuxtLink(to="/providers/types/TPageDataHandler") TPageDataHandler
								| ) => void
							td Sets the core function that fetches data from the server
						tr
							td refresh
							td (hardRefresh?: boolean) => Promise&lt;void&gt;
							td Re-runs data request. Cache will only be overridden if hardRefresh is true.
						tr
							td loadPageData
							td (opts?: { disableCache? }) => Promise&lt;void&gt;
							td Core method that triggers the data handler
						tr
							td setFilter
							td
								| (filter: 
								NuxtLink(to="/providers/interfaces/IDataFilter") IDataFilter
								|  | null) => void
							td Updates filter and resets pagination
						tr
							td setSortList
							td
								| (sort: 
								NuxtLink(to="/providers/interfaces/IDataSort") IDataSort
								| []) => void
							td Updates sorting and resets pagination
						tr
							td setContextKey
							td (key: string) => void
							td Sets a stable key for Nuxt hydration and caching
		KPanel
			template(#header) Expected Row Structure
			p.api-description Each row returned by your #[code setPageDataHandler] must be a plain object with a unique identifier field (default: #[code id]). Your handler is responsible for pagination, filtering, and sorting — the provider only forwards the current state parameters.
			CodeBlock(lang="typescript")
				pre.
					// Handler return shape
					return {
					    rowCount: 42,          // total matching records
					    rows: [                 // current page slice only
					        { id: 1, name: 'Alice', role: 'Admin' },
					        { id: 2, name: 'Bob',   role: 'User'  }
					    ]
					}
			p.api-description The #[code id] field name is configurable via the #[code idKey] constructor option.
</template>

<script lang="ts" setup>
	definePageMeta({})
</script>

<style lang="sass"></style>
