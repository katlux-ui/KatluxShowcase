<template lang="pug">
h1 KProductItemData Interface
p.api-description The data shape expected by e-commerce block components such as #[code KEcommerceProductList]. Each item must have at minimum an #[code id] and #[code title]; all other fields are optional.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Usage Example
					p Return rows matching this shape from your data provider to power e-commerce block components.
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import type { KProductItemData } from '@katlux/providers'

						const products: KProductItemData[] = [
						    {
						        id: 1,
						        title: 'Wireless Headphones',
						        image: '/images/headphones.jpg',
						        price: 149.99,
						        currency: 'USD',
						        description: 'Premium noise-cancelling wireless headphones.',
						        // Any extra fields are also accepted
						        sku: 'WH-001',
						        stock: 24
						    },
						    {
						        id: 2,
						        title: 'Mechanical Keyboard',
						        price: 89.99,
						        currency: 'EUR'
						    }
						]
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Properties
				table.api-table
					thead
						tr
							th Property
							th Type
							th Required
							th Description
					tbody
						tr
							td id
							td string | number
							td ✓
							td Unique product identifier.
						tr
							td title
							td string
							td ✓
							td Display name shown in the product card.
						tr
							td image
							td string
							td —
							td URL or path to the product image.
						tr
							td price
							td number
							td —
							td Numeric price value. Display formatting is handled by the component.
						tr
							td currency
							td string
							td —
							td ISO 4217 currency code (e.g. #[code 'USD'], #[code 'EUR']).
						tr
							td description
							td string
							td —
							td Short descriptive text displayed below the product title.
						tr
							td [key: string]
							td any
							td —
							td Any additional fields are forwarded to action callbacks and are accessible in custom slot templates.
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
