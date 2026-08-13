<template lang="pug">
h1 KProductRowAction Interface
p.api-description Defines a single action button displayed on a product card in e-commerce block components. Pass an array of these to the #[code :actions] prop of #[code KEcommerceProductList].

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Usage Example
					p Define actions and bind them to a product list block.
			template(#code)
				CodeBlock(lang="vue")
					pre(v-pre).
						&lt;template lang="pug"&gt;
						KEcommerceProductList(
						    :dataProvider="provider"
						    :actions="productActions"
						)
						&lt;/template&gt;

						&lt;script lang="ts" setup&gt;
						import type { KProductRowAction, KProductItemData } from '@katlux/providers'

						const productActions: KProductRowAction[] = [
						    {
						        label: 'Add to Cart',
						        icon: 'cart-plus',
						        color: 'primary',
						        action: (item: KProductItemData) => {
						            cart.add(item)
						        }
						    },
						    {
						        label: 'Remove',
						        icon: 'trash',
						        color: 'danger',
						        action: (item: KProductItemData) => {
						            products.delete(item.id)
						        }
						    }
						]
						&lt;/script&gt;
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
							td label
							td string
							td ✓
							td Button label text displayed to the user.
						tr
							td action
							td (item: KProductItemData) => void
							td ✓
							td Callback invoked when the button is clicked, receiving the full product item.
						tr
							td icon
							td string
							td —
							td Icon name to display alongside the label.
						tr
							td color
							td 'primary' | 'danger' | 'success' | 'warning' | 'info' | 'light' | 'dark' | 'default'
							td —
							td Button colour variant. Defaults to #[code 'default'].
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
