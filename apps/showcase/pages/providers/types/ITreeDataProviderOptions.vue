<template lang="pug">
h1 ITreeDataProviderOptions Interface
p.api-description
	| Constructor options for tree data providers. Extends 
	NuxtLink(to="/providers/types/IDataProviderOptions") IDataProviderOptions
	|  with four additional tree-specific settings that control hierarchy resolution and pagination behaviour.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Usage Example
					p Pass an options object to any tree data provider constructor.
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import { CAPITreeServerDataProvider } from '@katlux/providers/data'

						const provider = new CAPITreeServerDataProvider({
						    // Inherited from IDataProviderOptions
						    pageSize: 50,
						    cacheStrategy: 'Memory',
						    cacheLifetime: 30000,

						    // Tree-specific
						    idKey: 'id',
						    parentKey: 'parentId',
						    expandedByDefault: false,
						    paginateBy: 'root'   // count only root nodes for pagination
						})
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Tree-Specific Properties
				p.api-description These four fields are added on top of all properties inherited from 
					NuxtLink(to="/providers/types/IDataProviderOptions") IDataProviderOptions
					| .
				table.api-table
					thead
						tr
							th Property
							th Type
							th Default
							th Description
					tbody
						tr
							td idKey
							td string
							td 'id'
							td Field name on each row used as the unique node identifier.
						tr
							td parentKey
							td string
							td 'parentId'
							td Field name on each row that references the parent node's ID. Root nodes must have #[code null] for this field.
						tr
							td expandedByDefault
							td boolean
							td false
							td When #[code true], all nodes are treated as expanded on the initial load (server-side only).
						tr
							td paginateBy
							td
								NuxtLink(to="/providers/types/TreePaginationMode") TreePaginationMode
							td 'all'
							td Controls what #[code rowCount] refers to: all visible nodes (#[code 'all']) or root nodes only (#[code 'root']).
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
