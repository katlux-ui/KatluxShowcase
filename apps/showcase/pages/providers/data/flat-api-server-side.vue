<template lang="pug">
h1 Flat API ServerSide DataProvider
p.api-description The CAPIFlatServerDataProvider connects the ServerSide flat logic with the RequestProvider to seamlessly interact with remote server endpoints expecting pagination and sorting queries.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Flat API ServerSide Details
					p Designed to power Datatables and Lists by automatically pushing route queries to backend API structures.
					p 
						b Extends: 
						NuxtLink(to="/providers/data/flat-server-side") Flat ServerSide DataProvider
						br
						b Uses: 
						NuxtLink(to="/providers/request/request-provider") RequestProvider
			template(#code)
				CodeBlock
					pre.
						// --- Client Side (Vue) ---
						import { CAPIFlatServerDataProvider } from '@katlux/providers/data'

						const provider = new CAPIFlatServerDataProvider({
						    cacheStrategy: 'Memory',
						    cacheLifetime: 30000
						})

						await provider.setAPIUrl('/api/v1/users/search')
						// Automatically initiates: GET /api/v1/users/search?pageNumber=1&pageSize=10

						// Sending data to the server
						await provider.create({ name: 'John Smith', role: 'Admin' })

						// --- Server Side (Nuxt Nitro) ---
						// server/api/v1/users/search.get.ts
						export default defineEventHandler(async (event) => {
						    const query = getQuery(event)

						    // API ServerSide automatically sends these serialized variables as URL Strings:
						    // Format arriving: ?pageNumber=1&pageSize=10&sortList=[{"field":"id","direction":"asc"}]&filter={"active":true, "field":...}
						    const pageNumber = parseInt(query.pageNumber as string) || 1
						    const pageSize = parseInt(query.pageSize as string) || 10
						    const sortList = query.sortList ? JSON.parse(query.sortList as string) : []
						    const filter = query.filter ? JSON.parse(query.filter as string) : null

						    // Apply query mapping directly to your Database / ORM layer
						    const { rows, count } = await fetchDatabaseUsers(pageNumber, pageSize, sortList, filter)

						    // Expected returning structure format: { rows: Array&lt;any&gt;, rowCount: number }
						    return {
						        rows: rows,
						        rowCount: count
						    }
						})

						// server/api/v1/users/search.post.ts
						export default defineEventHandler(async (event) => {
						    // Capturing client `create` payload exactly as constructed
						    const payload = await readBody(event) // Format: { name: 'John Smith', role: 'Admin' }
						    const result = await insertDatabaseUser(payload)
						    // Expected returning structure format: { id: 2, name: 'John Smith', role: 'Admin' }
						    return result
						})
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Constructor Properties (IDataProviderOptions)
				p.api-description Configuration options passed when initializing the API provider.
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
							td Number of items to fetch per page (sent to API)
						tr
							td currentPage
							td number
							td 1
							td Initial page number (sent to API)
						tr
							td filter
							td IDataFilter
							td null
							td Initial filter (sent as query object to API)
						tr
							td sortList
							td IDataSort[]
							td []
							td Initial sorting (sent as query object to API)
						tr
							td SSR
							td boolean
							td false
							td Enables Nuxt useAsyncData integration for SEO and hydration
						tr
							td cacheStrategy
							td 
								NuxtLink(to="/providers/types/ECacheStrategy") ECacheStrategy
							td null
							td Strategy for caching API responses via RequestProvider
						tr
							td cacheLifetime
							td number
							td 0
							td TTL for API response cache
						tr
							td deduplicate
							td boolean
							td true
							td Prevents duplicate concurrent requests
						tr
							td refreshOnMutation
							td boolean
							td true
							td Re-runs loadPageData automatically on create/update/delete
						tr
							td urlPageParam
							td string
							td ''
							td URL query parameter key for two-way page synchronization
			KPanel
				template(#header) Methods & Reactive Properties
				p.api-description Reactive state and methods for controlling the server-side data flow.
				table.api-table
					thead
						tr
							th Name
							th Type
							th Description
					tbody
						tr
							td pageSize
							td Ref&lt;number&gt;
							td Current items per page (triggers reload)
						tr
							td currentPage
							td Ref&lt;number&gt;
							td Current active page (triggers reload)
						tr
							td rowCount
							td Ref&lt;number&gt;
							td Total records reported by the API
						tr
							td loading
							td Ref&lt;boolean&gt;
							td API request pending state
						tr
							td pageData
							td Ref&lt;any[]&gt;
							td Reactive array of the current page's results
						tr
							td apiUrl
							td Ref&lt;string&gt;
							td Target API endpoint
						tr
							td setAPIUrl
							td (url: string) => Promise&lt;void&gt;
							td Sets URL and initializes the page handler
						tr
							td loadPageData
							td (opts?: { disableCache? }) => Promise&lt;void&gt;
							td Triggers a fresh API fetch via useAsyncData
						tr
							td setFilter
							td (filter: IDataFilter | null) => void
							td Updates filter and resets to page 1
						tr
							td setSortList
							td (sort: IDataSort[]) => void
							td Updates sorting and resets to page 1
</template>

<script lang="ts" setup>
	definePageMeta({})
</script>

<style lang="sass"></style>
