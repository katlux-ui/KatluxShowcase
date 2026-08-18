<template lang="pug">
.integration-faq-page
	h1 Integration & FAQ
	p.api-description Learn how Katlux integrates with third-party libraries, GraphQL APIs, WebSockets, custom components, and e-commerce architectures.

	KTabs
		KTabItem(title="Customization & APIs" :isOpen="true")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) 🟢 Custom Vue Components
					p You can use your own Vue components alongside Katlux without restrictions. Katlux is modular; standard `.vue` files co-exist and render seamlessly within pages and layouts next to Katlux elements.
					CodeBlock(lang="vue")
						pre(v-pre).
							&lt;template lang="pug"&gt;
							.my-page
								// Standard custom component
								MyCustomHeader(:user="user")
								
								// Katlux components
								KPanel(title="Statistics")
									KLineChart(:dataProvider="statsProvider")
							&lt;/template&gt;

				KPanel
					template(#header) 🟢 External UI Libraries
					p You can install and use third-party component libraries (like Element Plus, PrimeVue, Vuetify, or Headless UI) alongside Katlux. They do not conflict, allowing you to gradually migrate to Katlux or utilize specialized third-party widgets.

				KPanel
					template(#header) 🟢 Custom APIs & WebSockets
					p Katlux handles dynamic, real-time, or custom data sources effortlessly. You can stream updates via WebSockets and mutate your data variables reactively.
					CodeBlock(lang="typescript")
						pre(v-pre).
							import { ref } from 'vue'
							import { CFlatClientDataProvider } from '@katlux/providers'

							const socketData = ref&lt;any[]&gt;([])
							const myProvider = new CFlatClientDataProvider({
								// Feeds from the reactive ref updated by WebSockets
								items: socketData 
							})

							const socket = new WebSocket('wss://api.example.com/live')
							socket.onmessage = (event) => {
								const update = JSON.parse(event.data)
								socketData.value = [...socketData.value, update]
								myProvider.refresh() // Triggers UI re-render
							}

				KPanel
					template(#header) 🟢 Arbitrary Data Sources
					p By subclassing `ADataProvider` or writing a custom page handler (`TPageDataHandler`), you can feed data from local databases (like IndexedDB, localStorage), files, or custom enterprise APIs directly into the components.

		KTabItem(title="GraphQL & TanStack")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) 📊 GraphQL Integration
					p You can query data using Apollo Client, Urql, or direct HTTP fetch calls. Pass the resolved data straight into a local `DataProvider` to power lists, grids, or charts.
					CodeBlock(lang="typescript")
						pre(v-pre).
							import { ref } from 'vue'
							import { CFlatClientDataProvider } from '@katlux/providers'

							const products = ref([])
							const productsProvider = new CFlatClientDataProvider({ items: products })

							async function fetchGraphQL() {
								const res = await fetch('https://api.example.com/graphql', {
									method: 'POST',
									headers: { 'Content-Type': 'application/json' },
									body: JSON.stringify({
										query: `query GetProducts { products { id title price } }`
									})
								})
								const { data } = await res.json()
								products.value = data.products
								productsProvider.refresh()
							}

				KPanel
					template(#header) ⚡ TanStack (Query, Table, Virtual)
					p While Katlux features its own `@katlux/providers` package, you can completely swap it out or complement it with TanStack. Standard UI components like #[code KDatatable] only require a conformant data provider interface, meaning you can easily wrap TanStack Query outcomes.
					CodeBlock(lang="typescript")
						pre(v-pre).
							import { useQuery } from '@tanstack/vue-query'
							import { CFlatClientDataProvider } from '@katlux/providers'

							// 1. Fetch using TanStack Query
							const { data: users, isLoading } = useQuery({
								queryKey: ['users'],
								queryFn: () => fetch('/api/users').then(res => res.json())
							})

							// 2. Wrap the outcome for Katlux components
							const usersProvider = computed(() => new CFlatClientDataProvider({
								items: users.value || []
							}))

		KTabItem(title="E-Commerce Utility")
			KGrid(direction="column" gap="lg")
				.info-banner
					p #[strong Customer-Facing E-Commerce:] Katlux goes beyond back-office systems. With `@katlux/block-ecommerce`, high-performance rendering, and runtime presetting, it is built to deliver fast, highly branded online shopping storefronts.

				KPanel
					template(#header) 🛍️ Product Catalog Lists & Grids
					p Utilize pre-composed layout blocks like #[code KProductList] and #[code KProductListItem] to build category grids with built-in responsive sizing (list vs grid layouts), card actions, and pricing tags.

				KPanel
					template(#header) 🎨 White-Labeled Storefronts (Runtime Presets)
					p A single codebase can render entirely different design identities for different sub-brands or shops. The presetting engine swaps out components' SCSS custom variables, border radius styles, colors, and layout templates dynamically based on active presets.

				KPanel
					template(#header) 💾 Persistent Cart & Search Caching
					p Maintain cart states, user preferences, and filter configurations across page reloads. The providers module integrates with cookies, sessionStorage, or IndexedDB out-of-the-box.

				KPanel
					template(#header) 🚀 SEO & SSR Out-of-the-box
					p Page loading speeds directly affect conversions. Built natively for Nuxt 3, Katlux supports full Server-Side Rendering (SSR) so that crawlers can index products instantly, and users get immediate, high-fidelity layouts.

		KTabItem(title="Ecosystem Comparison")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) ⚖️ Katlux vs. Other Toolkits
					p View how Katlux compares to common stacks and methodologies:
					
					.table-wrapper
						table.api-table
							thead
								tr
									th Feature
									th Katlux Ecosystem
									th Tailwind UI Stacks (e.g. Nuxt UI)
									th Headless + Manual CSS
							tbody
								tr
									td #[strong Theming & Styling]
									td Decoupled runtime presets (dynamic CSS variables and template swapping)
									td CSS utility-first (overrides require deep config mapping or classes)
									td Clean slate (styles must be built entirely from scratch)
								tr
									td #[strong Data Hooking]
									td Built-in `@katlux/providers` (automatic search, filters, pagination)
									td Manual setup (you fetch data and wire it up to DOM inputs manually)
									td Headless (requires significant boilerplate query binding)
								tr
									td #[strong Performance]
									td Native virtualization and Canvas-first chart rendering
									td Standard DOM rendering (slows down with large grids)
									td Highly custom (virtualization is manual config)
								tr
									td #[strong Multi-Tenant / SaaS]
									td Exceptional; change complete theme structures on the fly
									td Average; hard to change layout templates dynamically
									td High boilerplate; custom code needed per tenant
</template>

<script lang="ts" setup>
definePageMeta({})
</script>

<style lang="scss" scoped>
.integration-faq-page {
	padding-bottom: var(--gap-lg, 2rem);

	p {
		margin-bottom: 1rem;
		line-height: 1.6;
	}

	:not(pre) > code {
		background-color: var(--neutral-200);
		color: var(--font-color-primary);
		padding: 0.2rem 0.4rem;
		border-radius: var(--border-radius-sm, 4px);
		font-family: var(--font-family-mono, monospace);
		font-size: 0.9em;
	}

	.info-banner {
		background-color: var(--info-color-light, #eff6ff);
		border-left: 4px solid var(--info-color, #3b82f6);
		padding: 1.25rem 1.5rem;
		border-radius: var(--border-radius-md, 8px);
		color: var(--font-color-primary, #1e293b);
		font-size: 0.95rem;
		line-height: 1.6;
		margin-bottom: 0.5rem;

		strong {
			color: var(--info-color, #2563eb);
		}
	}

	.table-wrapper {
		width: 100%;
		overflow-x: auto;
		margin-top: 1rem;
		border: 1px solid var(--border-color-light);
		border-radius: var(--border-radius-md);
	}

	.api-table {
		width: 100%;
		border-collapse: collapse;
		margin: 0;

		th, td {
			padding: 0.875rem 1rem;
			border-bottom: 1px solid var(--border-color-light);
			text-align: left;
			font-size: 0.9rem;
			line-height: 1.5;
		}

		th {
			font-weight: 600;
			background-color: var(--neutral-200);
			color: var(--font-color-heading);
			white-space: nowrap;
		}

		tbody tr:last-child td {
			border-bottom: none;
		}
	}
}
</style>
