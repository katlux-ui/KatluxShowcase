<template lang="pug">
.blocks-landing
	h1 Blocks
	p.api-description Katlux Blocks are high-level, production-ready UI compositions that combine multiple Katlux components into complete, domain-specific features. Each block is distributed as its own optional package and registers globally in both Vue 3 and Nuxt 3 — no manual component imports required.

	KGrid(direction="column" gap="lg")
		section
			h2.section-title Description
			KGrid(gap="lg")
				KPanel
					template(#header) 📈 Charts (#[code @katlux/block-charts])
					p Interactive data visualization blocks powered by D3. Includes Line, Area, Bar, Pie, Scatter and Heatmap charts — all accepting an #[code ADataProvider] for live data feeds.
				KPanel
					template(#header) 🛒 E-Commerce (#[code @katlux/block-ecommerce])
					p Ready-made storefront UI blocks including product lists, filters and cart flows. Designed to integrate directly with server-side data providers for real-time inventory.

		KPanel
			template(#header) Installation
			p Install the block packages you need alongside the core toolkit:
			CodeBlock(lang="bash")
				pre.
					# Charts block
					npm install @katlux/toolkit@alpha @katlux/block-charts@alpha

					# E-Commerce block
					npm install @katlux/toolkit@alpha @katlux/block-ecommerce@alpha

					# Or install both
					npm install @katlux/toolkit@alpha @katlux/block-charts@alpha @katlux/block-ecommerce@alpha
			p.api-description Register block packages for your framework:
			KTabs
				KTabItem(title="Vue 3 (Vite)" :isOpen="true")
					CodeBlock(lang="typescript")
						pre.
							// vite.config.ts
							import katlux from '@katlux/toolkit/vite'
							import charts from '@katlux/block-charts/vite'
							import ecommerce from '@katlux/block-ecommerce/vite'

							export default defineConfig({
							    plugins: [
							        vue(),
							        katlux({ blocks: [charts(), ecommerce()] })
							    ]
							})

							// src/main.ts
							import { createKatlux } from '@katlux/toolkit/vue'
							import charts from '@katlux/block-charts/vue'
							import ecommerce from '@katlux/block-ecommerce/vue'

							app.use(createKatlux({
							    blocks: [charts(), ecommerce()]
							}))
				KTabItem(title="Nuxt 3")
					CodeBlock(lang="typescript")
						pre.
							// nuxt.config.ts
							export default defineNuxtConfig({
							    modules: [
							        '@katlux/toolkit',
							        '@katlux/block-charts',
							        '@katlux/block-ecommerce'
							    ]
							})

		KPanel
			template(#header) Usage — Charts Block
			p Once installed, chart components are available globally. Pair them with any #[code ADataProvider] for reactive data:
			CodeBlock(lang="typescript")
				pre.
					import { CFlatClientDataProvider } from '@katlux/providers'

					const provider = new CFlatClientDataProvider()
					provider.setData([
					    { month: 'Jan', revenue: 12000 },
					    { month: 'Feb', revenue: 18500 },
					    { month: 'Mar', revenue: 14200 }
					])
			CodeBlock(lang="vue")
				pre(v-pre).
					&lt;template lang="pug"&gt;
					KLineChart(
					    :dataProvider="provider"
					    xField="month"
					    yField="revenue"
					)
					&lt;/template&gt;

		KPanel
			template(#header) Usage — E-Commerce Block
			p Product list blocks connect to your API via an API data provider (#[code CAPIFlatClientDataProvider] in Vue 3 / CSR apps, or #[code CAPIFlatServerDataProvider] with Nuxt SSR) for real-time pagination and filtering:
			CodeBlock(lang="typescript")
				pre.
					import { CAPIFlatClientDataProvider } from '@katlux/providers'

					const provider = new CAPIFlatClientDataProvider({ pageSize: 24 })
					await provider.setAPIUrl('/api/v1/products')
			CodeBlock(lang="vue")
				pre(v-pre).
					&lt;template lang="pug"&gt;
					KProductList(:dataProvider="provider")
					&lt;/template&gt;
</template>

<script lang="ts" setup>
// Blocks section landing page
</script>

<style lang="scss" scoped>
.blocks-landing {
	padding-bottom: var(--gap-lg, 2rem);

	.section-title {
		font-size: 1.25rem;
		font-weight: 700;
		margin-bottom: 1rem;
		color: var(--font-color-heading, #111827);
	}

	p {
		margin-bottom: 1rem;
		line-height: 1.6;
	}
}
</style>
