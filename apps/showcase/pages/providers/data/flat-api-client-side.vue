<template lang="pug">
h1 Flat API ClientSide DataProvider
p.api-description The CAPIFlatClientDataProvider extends the standard ClientSide provider to interact directly with internal or external APIs via the RequestProvider to manage flat data structures.

ShowcaseViewer
	template(#showcase)
		KPanel
			template(#header) Flat API ClientSide Details
			p This provider manages data fetching, caching strategies, and deduplication for API requests, updating the local UI state dynamically.
			p 
				b Extends: 
				NuxtLink(to="/providers/data/flat-client-side") Flat ClientSide DataProvider
				br
				b Uses: 
				NuxtLink(to="/providers/request/request-provider") RequestProvider
	template(#code)
		pre
			code
				| // --- Client Side (Vue) ---
				| import { CAPIFlatClientDataProvider } from '@katlux/providers/data'
				| 
				| const provider = new CAPIFlatClientDataProvider({
				|     cacheStrategy: 'Memory',
				|     cacheLifetime: 60000,
				|     refreshOnMutation: true
				| })
				| 
				| await provider.setAPIUrl('/api/v1/users') // Automatically fetches all data
				| 
				| // Performs POST /api/v1/users and refreshes list if refreshOnMutation is true
				| await provider.create({ name: 'Jane Doe' })
				| 
				| // --- Server Side (Nuxt Nitro) ---
				| // server/api/v1/users.get.ts
				| export default defineEventHandler(async (event) => {
				|     // ClientSide providers fetch the entire dataset directly
				|     // Pagination and filtering occurs locally in the browser.
				|     const allData = await fetchDatabaseUsers()
				|     
				|     // Expected structure by the Datatable and Katlux toolkit: { rows: Array&lt;any&gt;, rowCount: number }
				|     // rows: Must be a flat array of objects, e.g. [{id: 1, name: 'A'}, {id: 2, name: 'B'}]
				|     return {
				|         rows: allData,
				|         rowCount: allData.length
				|     }
				| })
				| 
				| // server/api/v1/users.post.ts
				| export default defineEventHandler(async (event) => {
				|     // Data arrives exactly as sent by the client `provider.create({ name: 'Jane Doe' })`
				|     const body = await readBody(event) // Format: { name: 'Jane Doe' }
				|     
				|     const newUser = await insertDatabaseUser(body)
				|     
				|     // Returning the inserted object integrates it back into the local cached DataProvider structure
				|     // Expected returned format: { id: 1, name: 'Jane Doe' }
				|     return newUser
				| })
	template(#api)
		KGrid(direction="column")
			KPanel
				template(#header) Constructor Properties
				p.api-description Configuration options passed when initializing the API provider.
				table.api-table
					thead
						tr
							th Property
							th Type
							th Description
					tbody
						tr
							td SSR
							td boolean
							td Indicates if Server Side Rendering requests are executed
						tr
							td cacheStrategy / cacheLifetime
							td 
								NuxtLink(to="/providers/types/ECacheStrategy") ECacheStrategy
								|  / number
							td Defines the caching behavior for the RequestProvider integration
						tr
							td refreshOnMutation
							td boolean
							td Re-fetches the entire list globally via API if create/update/delete are successfully resolved
			KPanel
				template(#header) Methods & Reactive Properties
				p.api-description Provides extended capabilities over CFlatClientDataProvider
				table.api-table
					thead
						tr
							th Name
							th Type
							th Description
					tbody
						tr
							td apiUrl
							td Ref&lt;string&gt;
							td The endpoint used by RequestProvider
						tr
							td setAPIUrl
							td (url: string) =&gt; Promise&lt;void&gt;
							td Sets the URL and immediately fetches data, populating allData
						tr
							td refreshData
							td () =&gt; Promise&lt;void&gt;
							td Fetches data via RequestProvider, respecting SSR and deduplication
						tr
							td create
							td (item: any) =&gt; Promise&lt;void&gt;
							td Sends a POST request to the API
						tr
							td update
							td (item: any) =&gt; Promise&lt;void&gt;
							td Sends a PUT request to the API
						tr
							td delete
							td (items: any[]) =&gt; Promise&lt;void&gt;
							td Sends a DELETE request to the API
</template>

<script lang="ts" setup>
	definePageMeta({})
</script>

<style lang="sass"></style>
