<template lang="pug">
h1 Tooltip
p.api-description Use the KTooltip component to display informative text when hovering over an element.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Contextual Information")
			template(#showcase)
				KGrid(justify="center" style="padding: 2rem;")
					KButton(type="primary") Hover Me (Tooltip Demo)
			template(#code)
				CodeBlock
					pre.
						// Note: KTooltip implementation details
						KTooltip(text="Helpful information")
						  KButton Hover Me
	KTabItem(title="API Reference")
		KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KTooltip component.
						table.api-table
							thead
								tr
									th Name
									th Type
									th Default
									th Description
							tbody
								tr
									td(colspan="4") Implementation pending detailed props
</template>

<script lang="ts" setup></script>

<style lang="scss" scoped>
</style>
