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
						import { CAPIFlatServerDataProvider } from '@katlux/providers'

						const provider = new CAPIFlatServerDataProvider({
						    cacheStrategy: 'Memory',
						    cacheLifetime: 30000
						})

						await provider.setAPIUrl('/api/v1/users/search')
						// Automatically initiates: GET /api/v1/users/search?pageNumber=1&pageSize=10

						// --- Server Side (Nuxt Nitro) ---
						// server/api/v1/users/search.get.ts
						export default defineEventHandler(async (event) => {
						    const query = getQuery(event)

						    // The provider automatically sends these 4 parameters as URL query strings:
						    //   pageNumber  — number string — current page (e.g. "1"), parse with parseInt
						    //   pageSize    — number string — items per page (e.g. "10"), parse with parseInt
						    //   sortList    — IDataSort[] serialized as JSON string — deserialize with JSON.parse
						    //   filter      — IDataFilter serialized as JSON string — deserialize with JSON.parse
						    const pageNumber = parseInt(query.pageNumber as string) || 1
						    const pageSize   = parseInt(query.pageSize   as string) || 10
						    const sortList   = query.sortList ? JSON.parse(query.sortList as string) : []
						    const filter     = query.filter    ? JSON.parse(query.filter    as string) : null

						    // Apply the parameters to your database / ORM layer
						    const { rows, count } = await fetchDatabaseUsers(pageNumber, pageSize, sortList, filter)

						    // Return shape must be: { rows: Array&lt;any&gt;, rowCount: number }
						    return {
						        rows: rows,
						        rowCount: count
						    }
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
							td Re-runs refresh automatically on delete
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
							td setPageDataHandler
							td
								| (handler: 
								NuxtLink(to="/providers/types/TPageDataHandler") TPageDataHandler
								| ) => void
							td Overrides the default HTTP API fetch handler with custom data loading logic.
						tr
							td refresh
							td (hardRefresh?: boolean) => Promise&lt;void&gt;
							td Re-runs data request. Cache will only be overridden if hardRefresh is true.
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
			KPanel
				template(#header) Expected API Parameters
				p.api-description The provider automatically appends these four query parameters to every GET request it makes to your API endpoint. All values are serialized as URL query strings.
				CodeBlock(lang="typescript")
					pre.
						// Full URL example:
						// GET /api/v1/users/search?pageNumber=2&pageSize=10&sortList=[...]&filter={...}
				table.api-table
					thead
						tr
							th Parameter
							th Type (after parsing)
							th Example value
							th Description
					tbody
						tr
							td pageNumber
							td number
							td 1
							td Current page index, starting at 1. Parse with #[code parseInt].
						tr
							td pageSize
							td number
							td 10
							td Number of records to return for the page. Parse with #[code parseInt].
						tr
							td sortList
							td IDataSort[] (JSON string)
							td [{"field":"name","direction":"asc"}]
							td JSON-serialized sort descriptors. Deserialize with #[code JSON.parse]. Empty array #[code []] when no sort is applied.
						tr
							td filter
							td IDataFilter (JSON string)
							td {"active":true}
							td JSON-serialized filter object. Deserialize with #[code JSON.parse]. #[code null] when no filter is active.
				CodeBlock(lang="typescript")
					pre.
						// IDataSort shape
						interface IDataSort {
						    field: string       // column / field name to sort by
						    direction: 'asc' | 'desc'
						}

						// IDataFilter shape
						interface IDataFilter {
						    field?: string | IDataFilter | IDataFilter[]
						    operator?: string
						    value?: unknown
						}
			KPanel
				template(#header) Expected Row Structure
				p.api-description Each row returned by the API must be a plain object. The only hard requirement is a unique identifier field (default: #[code id]). All other fields are up to your data model.
				CodeBlock(lang="typescript")
					pre.
						// Minimal row — just needs a unique key
						{ id: 1, name: 'Alice', role: 'Admin' }

						// Server response shape
						{
						    rowCount: 42,          // total records (used for pagination)
						    rows: [                 // current page slice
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
