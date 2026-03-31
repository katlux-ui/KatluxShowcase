<template lang="pug">
h1 Flat API ServerSide DataProvider
p.api-description The CAPIFlatServerDataProvider connects the ServerSide flat logic with the RequestProvider to seamlessly interact with remote server endpoints expecting pagination and sorting queries.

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
		pre
			code
				| // --- Client Side (Vue) ---
				| import { CAPIFlatServerDataProvider } from '@katlux/providers/data'
				| 
				| const provider = new CAPIFlatServerDataProvider({
				|     cacheStrategy: 'Memory',
				|     cacheLifetime: 30000
				| })
				| 
				| await provider.setAPIUrl('/api/v1/users/search')
				| // Automatically initiates: GET /api/v1/users/search?pageNumber=1&pageSize=10
				| 
				| // Sending data to the server
				| await provider.create({ name: 'John Smith', role: 'Admin' })
				| 
				| // --- Server Side (Nuxt Nitro) ---
				| // server/api/v1/users/search.get.ts
				| export default defineEventHandler(async (event) => {
				|     const query = getQuery(event)
				|     
				|     // API ServerSide automatically sends these serialized variables as URL Strings:
				|     // Format arriving: ?pageNumber=1&pageSize=10&sortList=[{"field":"id","direction":"asc"}]&filter={"active":true, "field":...}
				|     const pageNumber = parseInt(query.pageNumber as string) || 1
				|     const pageSize = parseInt(query.pageSize as string) || 10
				|     const sortList = query.sortList ? JSON.parse(query.sortList as string) : []
				|     const filter = query.filter ? JSON.parse(query.filter as string) : null
				|     
				|     // Apply query mapping directly to your Database / ORM layer
				|     const { rows, count } = await fetchDatabaseUsers(pageNumber, pageSize, sortList, filter)
				|     
				|     // Expected returning structure format: { rows: Array&lt;any&gt;, rowCount: number }
				|     return {
				|         rows: rows,
				|         rowCount: count
				|     }
				| })
				| 
				| // server/api/v1/users/search.post.ts
				| export default defineEventHandler(async (event) => {
				|     // Capturing client `create` payload exactly as constructed
				|     const payload = await readBody(event) // Format: { name: 'John Smith', role: 'Admin' }
				|     const result = await insertDatabaseUser(payload)
				|     // Expected returning structure format: { id: 2, name: 'John Smith', role: 'Admin' }
				|     return result
				| })
	template(#api)
		KGrid(direction="column")
			KPanel
				template(#header) Constructor Properties
				p.api-description Configuration options passed when initializing the API provider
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
							td Indicates if Server Side Rendering execution is active
						tr
							td pageSize
							td number
							td Defaults the pagination sizing requested per fetch. e.g. 10 or 25
						tr
							td deduplicate
							td boolean
							td Groups simultaneous identical request queries avoiding multiple database hits
						tr
							td cacheStrategy / cacheLifetime
							td 
								NuxtLink(to="/providers/types/ECacheStrategy") ECacheStrategy
								|  / number
							td Details caching rules using the RequestProvider mechanisms
			KPanel
				template(#header) Methods & Reactive Properties
				p.api-description Automatically injects pagination parameters to the RequestProvider
				table.api-table
					thead
						tr
							th Method
							th Description
					tbody
						tr
							td setAPIUrl(url: string)
							td Sets the endpoint and immediately attempts to fetch data using current pagination scopes
						tr
							td refreshData()
							td Re-fetches the data building query strings based on `page`, `pageSize`, `sortField`, etc.
						tr
							td create / update / delete
							td Same as ClientSide but ensures page variables stay consistent and caches are correctly flushed
</template>

<script lang="ts" setup>
	definePageMeta({})
</script>

<style lang="sass"></style>
