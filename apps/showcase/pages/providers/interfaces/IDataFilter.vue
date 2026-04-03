<template lang="pug">
h1 IDataFilter Interface
p.api-description Defines deeply recursive data filtering logic utilizing predefined Katlux EDataFilterOperator schemas explicitly.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) IDataFilter Capabilities
					p Filters map deep structures parsing recursive maps globally handling array inclusions natively and complex logical bounds naturally.
	KTabItem(title="API Reference")
				KGrid(direction="column")
					KPanel
						template(#header) Properties
						p.api-description IDataFilter definitions
						table.api-table
							thead
								tr
									th Property
									th Type
									th Description
							tbody
								tr
									td operator
									td EDataFilterOperator
									td Evaluates bounds correctly like '==', '>', 'in', or 'and' natively explicitly
								tr
									td active
									td boolean
									td Forces filtering engines securely mapping bypass options safely directly
								tr
									td field
									td TDataRow | IDataFilter[]
									td Provides internal structures parsing nesting capabilities evaluating naturally
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
