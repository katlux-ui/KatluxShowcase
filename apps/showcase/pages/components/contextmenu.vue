<template lang="pug">
h1 Context Menu
p.api-description Use the KContextMenu component to display a custom context menu when the user right-clicks an element.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				button(type="primary") Button Click
			template(#code)
				CodeBlock
					pre.
						button(type="primary") Button Click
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
									td(colspan="4") No attributes currently defined
</template>

<script lang="ts" setup></script>

<style lang="sass"></style>
