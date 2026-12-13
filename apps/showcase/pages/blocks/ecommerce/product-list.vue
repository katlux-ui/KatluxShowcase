<template lang="pug">
.product-list-page
	h1 Product List
	p.api-description Use the KProductList component to display e-commerce items gracefully in either a grid or list layout.

KTabs
	KTabItem(title="Examples" :isOpen="true")
			ShowcaseViewer
				template(#showcase)
					KGrid(direction="column")
						KPanel.mb-lg
							template(#header) Controls
							KGrid(:no-gap="false" align="center" gap="1rem")
								KButton(
									:class="layout === 'grid' ? 'primary' : 'default'" 
									@click="layout = 'grid'"
								) Grid Layout
								KButton(
									:class="layout === 'list' ? 'primary' : 'default'" 
									@click="layout = 'list'"
								) List Layout

						KPanel.mb-lg
							template(#header) Default Items
							KProductList(
								:data-provider="productDP"
								:layout="layout"
								grid-columns="3"
								:row-actions="rowActions"
							)

						KPanel.mb-lg
							template(#header) Custom Item Template (Slot)
							KProductList(
								:data-provider="productDP"
								:layout="layout"
								grid-columns="2"
							)
								template(#default="{ item }")
									.custom-product-card
										.card-header
											strong {{ item.title }}
											span.badge New
										.card-body
											p {{ item.description }}
										.card-footer
											span.price {{ new Intl.NumberFormat('en-US', { style: 'currency', currency: item.currency || 'USD' }).format(item.price) }}
											KButton(color="success" @click="buy(item)") Buy Now

						KPanel.mb-lg
							template(#header) Virtual Scrolling Catalog Grid (1,200 Products)
							p.description Demonstrates virtual windowing across a multi-column responsive grid with 1,200 catalog items, rendering only items in the viewport.
							KProductList(
								:data-provider="virtualProductDP"
								layout="grid"
								grid-columns="3"
								:virtualScroll="true"
								:itemHeight="360"
								:viewportHeight="600"
								:buffer="2"
							)

				template(#code)
					CodeBlock
						pre(v-pre).
							  // 1. Setup Data Provider
							  const productDP = new CFlatClientDataProvider({ pageSize: 5, currentPage: 1 })
							  productDP.setData(productsData)

							  // 2. Default List Component
							  KProductList(
							    :data-provider="productDP"
							    layout="grid"
							    grid-columns="3"
							    :row-actions="myRowActions"
							  )

							  // 3. With Custom Slot Element
							  KProductList(:data-provider="productDP" layout="list")
							    template(#default="{ item }")
							      .my-card
							        h2 {{ item.title }}
							        p {{ item.price }}

	KTabItem(title="API Reference")
					KGrid(direction="column")
						KPanel
							template(#header) Attributes
							p.api-description Configure the KProductList component using these attributes.
							table.api-table
								thead
									tr
										th Name
										th Type
										th Default
										th Description
								tbody
									tr
										td dataProvider
										td ADataProvider
										td -
										td Required. Data provider supplying the product items
									tr
										td layout
										td 'grid' | 'list'
										td 'grid'
										td The layout mode of the products container
									tr
										td rowActions
										td KProductRowAction[]
										td []
										td Action buttons (e.g. Add to Cart, View) for each product
									tr
										td gridColumns
										td number | string
										td 4
										td Number of columns to show when in grid layout mode
									tr
										td gap
										td string
										td '1rem'
										td Gap size between product cards
									tr
										td locale
										td string
										td undefined
										td Optional locale code for currency/price formatting
									tr
										td emptyText
										td string
										td 'No products found'
										td Custom text message displayed when the product list is empty
									tr
										td currentPage (v-model:currentPage)
										td number
										td undefined
										td Active page with two-way binding
									tr
										td pageSize (v-model:pageSize)
										td number
										td undefined
										td Page size with two-way binding
									tr
										td virtualScroll
										td boolean
										td false
										td Enable virtual windowing to render large catalogs in grid or list layout
									tr
										td itemHeight
										td number
										td 350 (grid) / 140 (list)
										td Height of each item in pixels for virtual calculations
									tr
										td viewportHeight
										td number
										td 600
										td Height of the virtual scrollable catalog viewport in pixels
									tr
										td buffer
										td number
										td 2
										td Extra row buffer before and after the visible viewport
		
						KPanel
							template(#header) Events
							p.api-description Events emitted by the KProductList component.
							table.api-table
								thead
									tr
										th Name
										th Payload
										th Description
								tbody
									tr
										td update:currentPage
										td number
										td Emitted when the active page changes
									tr
										td update:pageSize
										td number
										td Emitted when the page size changes

						KPanel
							template(#header) Slots
							table.api-table
								thead
									tr
										th Name
										th Props
										th Description
								tbody
									tr
										td default
										td { item, index }
										td Custom template for displaying a product item card
									tr
										td loading
										td { loading }
										td Custom loading state template
									tr
										td empty
										td -
										td Custom empty state template
</template>

<script lang="ts" setup>
import { ref } from 'vue'
import { CFlatClientDataProvider } from '@katlux/providers'
import type { KProductItemData, KProductRowAction } from '@katlux/block-ecommerce/types'

const layout = ref<'grid' | 'list'>('grid')

const products = ref([
	{
		id: 1,
		title: 'Wireless Headphones',
		description: 'High quality noise-cancelling wireless headphones with 30-hour battery life.',
		price: 199.99,
		currency: 'USD',
		image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=500&q=80'
	},
	{
		id: 2,
		title: 'Mechanical Keyboard',
		description: 'RGB backlit mechanical keyboard with tactile switches for typing and gaming.',
		price: 129.50,
		currency: 'USD',
		image: 'https://images.unsplash.com/photo-1595225476474-87563907a212?w=500&q=80'
	},
	{
		id: 3,
		title: 'Smart Watch',
		description: 'Fitness tracker and smartwatch with heart rate monitor, GPS, and sleep tracking.',
		price: 249.00,
		currency: 'USD',
		image: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=500&q=80'
	},
	{
		id: 4,
		title: 'Minimalist Desk Lamp',
		description: 'LED desk lamp with adjustable color temperature and brightness settings.',
		price: 45.99,
		currency: 'USD',
		image: 'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=500&q=80'
	},
	{
		id: 5,
		title: 'Ergonomic Office Chair',
		description: 'Adjustable mesh office chair with lumbar support and 3D armrests.',
		price: 299.00,
		currency: 'USD',
		image: 'https://images.unsplash.com/photo-1592078615290-033ee584e267?w=500&q=80'
	},
	{
		id: 6,
		title: 'Noise-Canceling Earbuds',
		description: 'True wireless earbuds with active noise cancellation and transparency mode.',
		price: 149.99,
		currency: 'USD',
		image: 'https://images.unsplash.com/photo-1606220588913-b3aecb492008?w=500&q=80'
	},
	{
		id: 7,
		title: 'Ultrawide Curved Monitor',
		description: '34-inch ultrawide curved gaming monitor with 144Hz refresh rate.',
		price: 499.00,
		currency: 'USD',
		image: 'https://images.unsplash.com/photo-1527443154391-507e9dc6c5bc?w=500&q=80'
	},
	{
		id: 8,
		title: 'Portable SSD 1TB',
		description: 'High-speed external solid state drive with USB-C connection.',
		price: 109.50,
		currency: 'USD',
		image: 'https://images.unsplash.com/photo-1628102491629-778571d893a3?w=500&q=80'
	},
	{
		id: 9,
		title: 'Webcam 4K',
		description: 'Ultra HD webcam for professional video conferencing and streaming.',
		price: 129.00,
		currency: 'USD',
		image: 'https://images.unsplash.com/photo-1598125553531-e407ea3cfcd6?w=500&q=80'
	},
	{
		id: 10,
		title: 'Mechanical Mouse',
		description: 'Ergonomic wireless gaming mouse with customizable RGB lighting and weights.',
		price: 79.99,
		currency: 'USD',
		image: 'https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?w=500&q=80'
	},
	{
		id: 11,
		title: 'Smart LED Light Strip',
		description: '16.4ft RGB LED strip lights with app and voice control.',
		price: 29.99,
		currency: 'USD',
		image: 'https://images.unsplash.com/photo-1550989460-0adf9ea622e2?w=500&q=80'
	},
	{
		id: 12,
		title: 'Fitness Resistance Bands set',
		description: 'Set of 5 premium exercise resistance bands with handles and door anchor.',
		price: 24.50,
		currency: 'USD',
		image: 'https://images.unsplash.com/photo-1598266663439-2056e6900339?w=500&q=80'
	},
	{
		id: 13,
		title: 'Aromatherapy Essential Oil Diffuser',
		description: 'Ultrasonic humidifier and oil diffuser with 7 color LED lights.',
		price: 35.00,
		currency: 'USD',
		image: 'https://images.unsplash.com/photo-1608564697071-fec56c54df11?w=500&q=80'
	},
	{
		id: 14,
		title: 'Cast Iron Skillet',
		description: 'Pre-seasoned 10.25-inch cast iron skillet for oven and stovetop use.',
		price: 19.90,
		currency: 'USD',
		image: 'https://images.unsplash.com/photo-1585235881476-0bf1db241eb1?w=500&q=80'
	},
	{
		id: 15,
		title: 'Yoga Mat with Alignment Lines',
		description: 'Non-slip eco-friendly yoga mat with body alignment system.',
		price: 45.00,
		currency: 'USD',
		image: 'https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?w=500&q=80'
	},
	{
		id: 16,
		title: 'Ceramic Pour Over Coffee Maker',
		description: 'Handcrafted ceramic coffee dripper for the perfect pour over brew.',
		price: 22.50,
		currency: 'USD',
		image: 'https://images.unsplash.com/photo-1497935586351-b67a49e012bf?w=500&q=80'
	},
	{
		id: 17,
		title: 'Stainless Steel Water Bottle',
		description: 'Double-wall vacuum insulated water bottle, keeps drinks cold for 24 hours.',
		price: 28.00,
		currency: 'USD',
		image: 'https://images.unsplash.com/photo-1602143407151-7111542de6e8?w=500&q=80'
	},
	{
		id: 18,
		title: 'Wireless Charging Pad',
		description: 'Fast wireless charger compatible with all Qi-enabled devices.',
		price: 15.99,
		currency: 'USD',
		image: 'https://images.unsplash.com/photo-1586816879360-004f5b0c51e3?w=500&q=80'
	},
	{
		id: 19,
		title: 'Electric Toothbrush',
		description: 'Sonic electric toothbrush with 5 brushing modes and smart timer.',
		price: 59.90,
		currency: 'USD',
		image: 'https://images.unsplash.com/photo-1559599076-9c7ceabb82db?w=500&q=80'
	},
	{
		id: 20,
		title: 'Compact Binoculars',
		description: 'High power compact binoculars for bird watching and travel.',
		price: 89.00,
		currency: 'USD',
		image: 'https://images.unsplash.com/photo-1510425463-bfb7ce2b8a7c?w=500&q=80'
	}
])

const productDP = new CFlatClientDataProvider({
	pageSize: 6,
	currentPage: 1
})
productDP.setData(products.value)

// Virtual Scrolling Catalog Data (1,200 Products)
const virtualProductsData = Array.from({ length: 1200 }, (_, i) => ({
	id: 1000 + i + 1,
	title: `Catalog Item #${i + 1}`,
	description: `High-performance product variant with item code SKU-${1000 + i + 1}.`,
	price: 19.99 + ((i * 7.5) % 250),
	currency: 'USD',
	image: [
		'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=500&q=80',
		'https://images.unsplash.com/photo-1595225476474-87563907a212?w=500&q=80',
		'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=500&q=80',
		'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=500&q=80'
	][i % 4]
}))
const virtualProductDP = new CFlatClientDataProvider()
virtualProductDP.setData(virtualProductsData)

const rowActions: KProductRowAction[] = [
	{
		label: 'View',
		icon: 'tabler:eye',
		color: 'light',
		action: (item: KProductItemData) => { alert(`Viewing ${item.title}`) }
	},
	{
		label: 'Add to Cart',
		icon: 'tabler:shopping-cart-plus',
		color: 'primary',
		action: (item: KProductItemData) => { alert(`Added ${item.title} to cart!`) }
	}
]

const buy = (item: KProductItemData) => {
	alert(`Bought ${item.title} via custom template!`)
}
</script>

<style lang="scss" scoped>
.product-list-page {


	h1 {
		margin-bottom: 0.5rem;
	}

	.mb-lg {
		margin-bottom: 2rem;
	}

	.custom-product-card {
		border: 2px dashed var(--border-color-medium, #ced4da);
		border-radius: var(--border-radius-lg, 12px);
		padding: 1.5rem;
		background: var(--bg-color-muted, #f8f9fa);
		display: flex;
		flex-direction: column;
		height: 100%;
		box-sizing: border-box;

		.card-header {
			display: flex;
			justify-content: space-between;
			align-items: center;
			margin-bottom: 1rem;
			font-size: 1.25rem;

			.badge {
				background: var(--color-danger, #dc3545);
				color: white;
				padding: 0.2rem 0.6rem;
				border-radius: 20px;
				font-size: 0.8rem;
				font-weight: bold;
			}
		}

		.card-body {
			flex-grow: 1;
			margin-bottom: 1rem;
		}

		.card-footer {
			display: flex;
			justify-content: space-between;
			align-items: center;
			padding-top: 1rem;
			border-top: 1px solid var(--border-color-light, #dee2e6);

			.price {
				font-size: 1.5rem;
				font-weight: bold;
				color: var(--color-success, #198754);
			}
		}
	}
}
</style>
