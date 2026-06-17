<template lang="pug">
h1 ITreeNode Interface
p.api-description The runtime representation of a single tree node as managed by client-side tree providers. This is the object your components receive via #[code pageData] when using a client-side tree provider.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) When you receive ITreeNode
					p Client-side tree providers (e.g. #[code CTreeClientDataProvider]) build and maintain #[code ITreeNode] objects internally. You interact with them via component callbacks.
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import type { ITreeNode } from '@katlux/providers'

						// Example: reading node state in a custom tree template
						const handleNodeClick = (node: ITreeNode) => {
						    console.log(node.id)          // unique identifier
						    console.log(node.parentId)    // null for root nodes
						    console.log(node.depth)       // 0 = root, 1 = child, ...
						    console.log(node.hasChildren) // whether the node can be expanded
						    console.log(node.isExpanded)  // current expansion state
						    console.log(node.data)        // the raw row object from your data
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
							td The unique identifier for the node, derived from the row's #[code idKey] field.
						tr
							td parentId
							td string | number | null
							td The parent node's ID. #[code null] for root nodes.
						tr
							td depth
							td number
							td Nesting depth. #[code 0] = root, #[code 1] = direct children, and so on.
						tr
							td hasChildren
							td boolean
							td Whether this node has any children (expanded or not).
						tr
							td isExpanded
							td boolean
							td Current expansion state. Toggled by user interaction or #[code toggleNode()].
						tr
							td data
							td
								NuxtLink(to="/providers/types/TDataRow") TDataRow
							td The original raw row object from your data source.
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
