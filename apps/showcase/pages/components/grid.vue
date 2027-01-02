<template lang="pug">
h1 Grid
p.api-description Use the KGrid component to create flexible, responsive layouts based on CSS Flexbox.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Responsive Flex Grid")
			template(#showcase)
				KGrid(align="stretch" direction="column")
					KGrid(align="stretch" flexChild=true justify="space-between")
						KPanel content1asdasdasdasd
						KPanel content1asdasd
						KPanel content1sdasdasd
						KPanel content1
						KPanel content1asdasdaasdasd
							|
							KButton Button1
						KPanel content1
						KPanel content1
						KPanel content1
						KPanel content1
						KPanel content1
						KPanel content1
						KPanel content1
						KPanel content1
						KPanel content1
					KGrid(align="stretch" direction="column")
						KPanel content1asdasdasdasd
						KPanel content1asdasd
						KPanel content1sdasdasd
						KButton Button1

			template(#code)
				CodeBlock
					pre.
						KGrid(:flex-child="true" align="stretch" justify="space-between")
						  KPanel Item 1
						  KPanel Item 2
						  KPanel Item 3
	KTabItem(title="API Reference")
		KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KGrid component using these attributes.
						table.api-table
							thead
								tr
									th Name
									th Type
									th Default
									th Description
							tbody
								tr
									td direction
									td 'row' | 'column'
									td 'row'
									td The flex-direction of the grid
								tr
									td wrap
									td 'wrap' | 'nowrap'
									td 'wrap'
									td Defines whether flex items are forced onto one line or can wrap
								tr
									td flexChild
									td boolean
									td false
									td Applies basic flex sizing (flex: 1) to direct children
								tr
									td align
									td 'start' | 'center' | 'end' | 'stretch' | 'baseline'
									td 'start'
									td Aligns items vertically (align-items)
								tr
									td justify
									td 'start' | 'center' | 'end' | 'space-between' | 'around' | 'evenly'
									td 'start'
									td Aligns items horizontally (justify-content)
								tr
									td noGap
									td boolean
									td false
									td Removes the default gap between flex items
</template>

<script lang="ts" setup></script>

<style lang="sass"></style>
