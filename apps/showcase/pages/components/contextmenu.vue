<template lang="pug">
h1 Context Menu
p.api-description Use the KContextMenu component to display a custom context menu when the user right-clicks an element.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Basic Usage")
			template(#showcase)
				.context-area
					span Right-click anywhere in this box
					KContextMenu
						template(#default="{ close }")
							KGrid(direction="column" noGap)
								a.menu-link(href="#" @click.prevent="close")
									KIcon(iconname="file")
									| Edit
								a.menu-link(href="#" @click.prevent="close")
									KIcon(iconname="file")
									| Duplicate
								a.menu-link.text-danger(href="#" @click.prevent="close")
									KIcon(iconname="close")
									| Delete

			template(#code)
				CodeBlock
					pre(v-pre).
						.context-area
							span Right-click anywhere in this box
							KContextMenu
								template(#default="{ close }")
									KGrid(direction="column" noGap)
										a.menu-link(href="#" @click.prevent="close")
											KIcon(iconname="file")
											| Edit
										a.menu-link(href="#" @click.prevent="close")
											KIcon(iconname="file")
											| Duplicate
										a.menu-link.text-danger(href="#" @click.prevent="close")
											KIcon(iconname="close")
											| Delete

		ShowcaseViewer(title="Tree Node Context Menu")
			template(#showcase)
				KTree(:dataProvider="treeProvider" labelField="name")
					template(#item="{ data }")
						.tree-node
							KIcon(v-if="data.type === 'folder'" iconname="folder")
							KIcon(v-else-if="data.type === 'file'" iconname="file")
							span {{ data.name }}
							
							KContextMenu
								template(#default="{ close }")
									KGrid(direction="column" noGap)
										a.menu-link(href="#" @click.prevent="close")
											KIcon(iconname="file")
											| Rename "{{ data.name }}"
										a.menu-link.text-danger(href="#" @click.prevent="close")
											KIcon(iconname="close")
											| Delete

			template(#code)
				CodeBlock
					pre(v-pre).
						KTree(:dataProvider="treeProvider" labelField="name")
							template(#item="{ data }")
								.tree-node
									KIcon(v-if="data.type === 'folder'" iconname="folder")
									KIcon(v-else-if="data.type === 'file'" iconname="file")
									span {{ data.name }}
									
									KContextMenu
										template(#default="{ close }")
											KGrid(direction="column" noGap)
												a.menu-link(href="#" @click.prevent="close")
													KIcon(iconname="file")
													| Rename "{{ data.name }}"
												a.menu-link.text-danger(href="#" @click.prevent="close")
													KIcon(iconname="close")
													| Delete
						
						script(lang="ts" setup).
							import { CTreeClientDataProvider } from '@katlux/providers'
							
							const treeProvider = new CTreeClientDataProvider({ idKey: 'id', parentKey: 'parentId' })
							treeProvider.setData([
								{ id: 1, parentId: null, name: 'Root Folder', type: 'folder' },
								{ id: 2, parentId: 1, name: 'Documents', type: 'folder' },
								{ id: 3, parentId: 2, name: 'Report.pdf', type: 'file' },
							])

	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Attributes
				p.api-description Configure the KContextMenu component using these attributes.
				table.api-table
					thead
						tr
							th Name
							th Type
							th Default
							th Description
					tbody
						tr
							td v-model:isOpen
							td Boolean
							td false
							td Controls the visibility of the context menu (can be used for manual control).
						tr
							td x
							td Number
							td undefined
							td The manual horizontal coordinate (clientX) where the menu should open.
						tr
							td y
							td Number
							td undefined
							td The manual vertical coordinate (clientY) where the menu should open.
						tr
							td target
							td String | HTMLElement
							td undefined
							td CSS Selector or HTMLElement to attach the contextmenu event listener to. If omitted and coordinates are not set, defaults to the parent element.
						tr
							td teleportTo
							td String
							td undefined
							td Specifies a target element to teleport the menu into (e.g. '#app' or 'body'). If omitted, defaults to the current modal portal if inside a KModal, otherwise 'body'.
			
			KPanel
				template(#header) Slots
				p.api-description Slots available for custom content templates.
				table.api-table
					thead
						tr
							th Name
							th Props
							th Description
					tbody
						tr
							td default
							td { close: () => void }
							td Content of the context menu. Exposes a close function to hide the menu when clicked.
</template>

<script lang="ts" setup>
import { CTreeClientDataProvider } from '@katlux/providers'

const treeProvider = new CTreeClientDataProvider({ idKey: 'id', parentKey: 'parentId' })
treeProvider.setData([
	{ id: 1, parentId: null, name: 'Root Folder', type: 'folder' },
	{ id: 2, parentId: 1, name: 'Documents', type: 'folder' },
	{ id: 3, parentId: 2, name: 'Report.pdf', type: 'file' },
])
</script>

<style lang="scss" scoped>
.context-area {
	display: flex;
	align-items: center;
	justify-content: center;
	height: 200px;
	border: 2px dashed var(--border-color);
	border-radius: var(--border-radius);
	background-color: var(--background-color-soft);
	color: var(--text-color-muted);
	user-select: none;
	cursor: context-menu;
	position: relative;
	transition: all 0.2s ease;

	&:hover {
		border-color: var(--primary-color);
		background-color: var(--primary-color-soft);
		color: var(--primary-color);
	}
}

.menu-link {
	display: flex;
	align-items: center;
	gap: 8px;
	padding: 8px 16px;
	color: var(--font-color-dark, #333);
	text-decoration: none;
	border-radius: var(--border-radius, 4px);
	transition: background-color 0.2s ease;
	cursor: pointer;
	min-width: 150px;

	&:hover {
		background-color: var(--neutral-100, #f5f5f5);
	}

	&.text-danger {
		color: var(--button-bg-danger, #ef4444);
		
		&:hover {
			background-color: rgba(239, 68, 68, 0.1);
		}
	}
}

.tree-node {
	display: flex;
	align-items: center;
	gap: 6px;
	padding: 4px;
	border-radius: var(--border-radius);
	cursor: context-menu;
	position: relative;
	
	&:hover {
		background-color: var(--background-color-soft);
	}
}
</style>
