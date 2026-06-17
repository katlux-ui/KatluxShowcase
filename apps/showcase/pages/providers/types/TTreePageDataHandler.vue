<template lang="pug">
h1 TTreePageDataHandler Type
p.api-description
	| The function signature that server-side tree providers call to load data. It extends 
	NuxtLink(to="/providers/types/TPageDataHandler") TPageDataHandler
	|  with a fifth #[code treeParams] argument carrying the full tree state needed for server-side hierarchy resolution.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Usage Example
					p Assign a handler via #[code setPageDataHandler] in a server-side tree provider.
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import { CTreeServerDataProvider } from '@katlux/providers/data'
						import type { TTreePageDataHandler, IDataResult, IDataFilter, IDataSort, TreePaginationMode } from '@katlux/providers'

						const provider = new CTreeServerDataProvider()

						const myHandler: TTreePageDataHandler = async (
						    currentPage: number,
						    pageSize: number,
						    filter: IDataFilter,
						    sortList: IDataSort[],
						    treeParams: {
						        expandedNodes: (string | number)[],
						        parentKey: string,
						        idKey: string,
						        paginateBy: TreePaginationMode,
						        expandedByDefault: boolean
						    },
						    options?: { disableCache?: boolean }
						): Promise&lt;IDataResult&gt; => {
						    const { expandedNodes, parentKey, idKey, paginateBy } = treeParams

						    // Fetch root nodes + children of expanded nodes
						    const result = await db.taxonomy.fetchVisible({
						        expandedNodes,
						        parentKey,
						        idKey,
						        page: currentPage,
						        size: pageSize
						    })

						    return {
						        rowCount: result.total,
						        rows: result.items
						    }
						}

						await provider.setPageDataHandler(myHandler)
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Signature
				CodeBlock(lang="typescript")
					pre.
						type TTreePageDataHandler = (
						    currentPage:      number,
						    pageSize:         number,
						    filter:           IDataFilter,
						    sortList:         IDataSort[],
						    treeParams: {
						        expandedNodes:     (string | number)[],
						        parentKey:         string,
						        idKey:             string,
						        paginateBy:        TreePaginationMode,
						        expandedByDefault: boolean
						    },
						    options?: { disableCache?: boolean }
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
							td treeParams
							td object
							td Tree state options. See properties below.
						tr
							td options?.disableCache
							td boolean
							td When #[code true], the handler should bypass any caching and fetch fresh data.
			KPanel
				template(#header) Return Value
				p.api-description Must return (or resolve to) an 
					NuxtLink(to="/providers/types/IDataResult") IDataResult
					|  object containing #[code rows] and #[code rowCount].
			KPanel
				template(#header) treeParams Properties
				p.api-description The fifth argument is an object with the following tree-specific fields:
				table.api-table
					thead
						tr
							th Property
							th Type
							th Description
					tbody
						tr
							td expandedNodes
							td (string | number)[]
							td IDs of all nodes currently expanded by the user. Fetch root nodes plus the direct children of these IDs.
						tr
							td parentKey
							td string
							td Field name on each row that holds the parent reference. Mirrors the constructor option.
						tr
							td idKey
							td string
							td Field name on each row used as the unique node identifier. Mirrors the constructor option.
						tr
							td paginateBy
							td
								NuxtLink(to="/providers/types/TreePaginationMode") TreePaginationMode
							td Whether #[code rowCount] should reflect all visible nodes (#[code 'all']) or only root-level nodes (#[code 'root']).
						tr
							td expandedByDefault
							td boolean
							td Whether all nodes should be considered expanded. When #[code true], return all nodes regardless of #[code expandedNodes].
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
