<template lang="pug">
h1 ICompositeItem Interface
p.api-description Defines a single selection-value pair stored inside the modelValue collection of KCompositeInput.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Collection Binding Example
					p Represents an active key-value pair for multi-value field inputs (e.g. multi-language entries).
			template(#code)
				CodeBlock(lang="typescript")
					pre(v-pre).
						import type { ICompositeItem } from '@katlux/providers'

						const multiLangValues: ICompositeItem[] = [
						    { selection: 'en', value: 'Hello World' },
						    { selection: 'tr', value: 'Merhaba Dünya' },
						    { selection: 'de', value: 'Hallo Welt' }
						]
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Properties
				p.api-description Properties on ICompositeItem.
				table.api-table
					thead
						tr
							th Property
							th Type
							th Description
					tbody
						tr
							td selection
							td any
							td The key or object identifying the active selection item (e.g., language code 'en')
						tr
							td value
							td any
							td The entered input value corresponding to the active selection item
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
