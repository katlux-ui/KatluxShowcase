<template lang="pug">
h1 TPageDataHandler Type
p.api-description The function signature that all flat data providers call to load a page. You implement this when using a non-API provider (e.g. #[code CFlatServerDataProvider] or #[code CFlatClientDataProvider]) to connect your own data source.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Usage Example
					p Assign a handler via #[code setPageDataHandler] to supply data from any source — a local array, an ORM, or a custom API wrapper.
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import { CFlatClientDataProvider } from '@katlux/providers/data'
						import type { TPageDataHandler, IDataResult, IDataFilter, IDataSort } from '@katlux/providers'

						const provider = new CFlatClientDataProvider()

						const myHandler: TPageDataHandler = async (
						    currentPage: number,
						    pageSize: number,
						    filter: IDataFilter,
						    sortList: IDataSort[],
						    options?: { disableCache?: boolean }
						): Promise&lt;IDataResult&gt; => {
						    const offset = (currentPage - 1) * pageSize

						    // filter and sort are passed through — apply them to your data source
						    const all = await myDataSource.query({ filter, sortList })

						    return {
						        rowCount: all.length,
						        rows: all.slice(offset, offset + pageSize)
						    }
						}

						provider.setPageDataHandler(myHandler)
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Signature
				CodeBlock(lang="typescript")
					pre.
						type TPageDataHandler = (
						    currentPage: number,
						    pageSize:    number,
						    filter:      IDataFilter,
						    sortList:    IDataSort[],
						    options?:    { disableCache?: boolean }
						) => IDataResult | Promise&lt;IDataResult&gt;
			KPanel
				template(#header) Parameters
				table.api-table
					thead
						tr
							th Parameter
							th Type
							th Description
					tbody
						tr
							td currentPage
							td number
							td 1-based page index.
						tr
							td pageSize
							td number
							td Number of records per page.
						tr
							td filter
							td
								NuxtLink(to="/providers/interfaces/IDataFilter") IDataFilter
							td Active filter. May be #[code null] when no filter is applied.
						tr
							td sortList
							td
								NuxtLink(to="/providers/interfaces/IDataSort") IDataSort
								| []
							td Active sort descriptors. Empty array when no sort is applied.
						tr
							td options?.disableCache
							td boolean
							td When #[code true], the handler should bypass any caching and fetch fresh data.
			KPanel
				template(#header) Return Value
				p.api-description Must return (or resolve to) an 
					NuxtLink(to="/providers/types/IDataResult") IDataResult
					|  object containing #[code rows] and #[code rowCount].
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
