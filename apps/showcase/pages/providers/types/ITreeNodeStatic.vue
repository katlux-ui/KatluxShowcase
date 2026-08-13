<template lang="pug">
h1 ITreeNodeStatic Interface
p.api-description A static, expansion-state-free snapshot of a tree node. Used internally by tree providers for structural operations where expansion state is irrelevant (e.g. building the hierarchy map, computing depths, and resolving parent-child relationships).

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Difference from ITreeNode
					p
						NuxtLink(to="/providers/types/ITreeNode") ITreeNode
						|  is the full runtime node including reactive #[code isExpanded] state. #[code ITreeNodeStatic] is a simpler snapshot used during data processing — before expansion state is applied.
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import type { ITreeNodeStatic } from '@katlux/providers'

						// Typically produced during raw data ingestion before expansion is resolved
						const staticNode: ITreeNodeStatic = {
						    id: 42,
						    parentId: 10,
						    depth: 1,
						    hasChildren: true,
						    data: { id: 42, name: 'Category A', parentId: 10 }
						}
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Properties
				table.api-table
					thead
						tr
							th Property
							th Type
							th Description
					tbody
						tr
							td id
							td string | number
							td The unique identifier for the node.
						tr
							td parentId
							td string | number | null
							td The parent node's ID. #[code null] for root nodes.
						tr
							td depth
							td number
							td Nesting depth. #[code 0] = root.
						tr
							td hasChildren
							td boolean
							td Whether any children exist for this node.
						tr
							td data
							td
								NuxtLink(to="/providers/types/TDataRow") TDataRow
							td The original raw row object from the data source.
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
