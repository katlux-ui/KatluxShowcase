<template lang="pug">
h1 Layout
p.api-description The KLayout component provides a unified, slot-driven structural shell for Katlux applications. It handles semantic layout areas (header, aside, main, footer) with automatic presence-based adaptation and supports dynamic slot forwarding for preset developers.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Standard Application Layout")
			template(#showcase)
				.layout-preview-box
					KLayout
						template(#header)
							.mock-header
								span.brand 🚀 App Brand
								span.nav-links Overview • Products • Reports
						template(#aside)
							.mock-aside
								div.aside-item 📂 Dashboard
								div.aside-item 📊 Analytics
								div.aside-item ⚙️ Settings
						template(#main)
							.mock-main
								h3 Main Content Area
								p The main container fills the available space and handles scrolling.
						template(#footer)
							.mock-footer
								span © 2026 Katlux UI Toolkit. All rights reserved.
			template(#code)
				CodeBlock
					pre(v-pre).
						// Standard full application layout
						KLayout
						  template(#header)
						    AppHeader
						  template(#aside)
						    TreeNavigation
						  template(#main)
						    NuxtPage
						  template(#footer)
						    AppFooter

		ShowcaseViewer(title="Presence-Based Adaptation (e.g. Checkout / Login / Canvas)")
			template(#showcase)
				.layout-preview-box
					KLayout
						template(#header)
							.mock-header
								span.brand 🛒 Store Checkout
						template(#main)
							.mock-main.full-width
								h3 Full-Width Content (No Aside)
								p When the #aside slot is omitted, the layout automatically collapses the aside column and expands #main to 100% width.
						template(#footer)
							.mock-footer
								span Secure 256-bit Encryption Checkout
			template(#code)
				CodeBlock
					pre(v-pre).
						// Omitting #aside collapses the sidebar column automatically
						KLayout
						  template(#header)
						    CheckoutHeader
						  template(#main)
						    CheckoutForm
						  template(#footer)
						    CheckoutFooter

		ShowcaseViewer(title="Custom Preset Slots & Dynamic Slot Forwarding")
			template(#showcase)
				.layout-preview-box
					.mock-info-card
						p
							strong Dynamic Slot Forwarding: 
							| KLayout forwards all slots dynamically. When writing a custom preset, developers can define custom slots (e.g., #toolbar, #statusbar, #banner) and consume them without modifying the core toolkit.
			template(#code)
				CodeBlock
					pre(v-pre).
						// In your custom preset: presets/enterprise/components/KLayout/KLayout.vue
						&lt;template&gt;
						  &lt;div class="enterprise-layout"&gt;
						    &lt;div v-if="$slots.banner" class="banner"&gt;&lt;slot name="banner" /&gt;&lt;/div&gt;
						    &lt;header&gt;&lt;slot name="header" /&gt;&lt;/header&gt;
						    &lt;nav v-if="$slots.toolbar"&gt;&lt;slot name="toolbar" /&gt;&lt;/nav&gt;
						    &lt;div class="content"&gt;
						      &lt;aside v-if="$slots.aside"&gt;&lt;slot name="aside" /&gt;&lt;/aside&gt;
						      &lt;main&gt;&lt;slot name="main" /&gt;&lt;/main&gt;
						    &lt;/div&gt;
						    &lt;footer&gt;&lt;slot name="footer" /&gt;&lt;/footer&gt;
						    &lt;div v-if="$slots.statusbar"&gt;&lt;slot name="statusbar" /&gt;&lt;/div&gt;
						  &lt;/div&gt;
						&lt;/template&gt;

						// In your application template:
						KLayout
						  template(#banner) System maintenance scheduled tonight
						  template(#header) ...
						  template(#toolbar) Action toolbar buttons
						  template(#aside) ...
						  template(#main) ...
						  template(#statusbar) Server status: Online

	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Semantic Slots
				p.api-description KLayout standard slots and behavior.
				table.api-table
					thead
						tr
							th Slot
							th Scope
							th Description
					tbody
						tr
							td header
							td None
							td Top application bar, branding, global search, and navigation.
						tr
							td aside
							td None
							td Side navigation, tree menu, or contextual filters. When omitted, aside column collapses automatically.
						tr
							td main
							td None
							td Primary application content. If #main is not explicitly named, the default slot falls back into this container.
						tr
							td footer
							td None
							td Bottom application footer, copyright, auxiliary links, or legal notices.
						tr
							td [custom]
							td Dynamic
							td Any arbitrary slot name forwarded transparently to custom preset layout components.

			KPanel
				template(#header) CSS Custom Properties (Design Tokens)
				p.api-description Customize layout metrics across presets using CSS custom properties.
				table.api-table
					thead
						tr
							th Variable
							th Default
							th Description
					tbody
						tr
							td --layout-header-height
							td 60px
							td Height of the top header container.
						tr
							td --layout-header-bg
							td var(--background-color)
							td Background color of the header container.
						tr
							td --layout-sidebar-width
							td 240px
							td Column width for the aside/sidebar container.
						tr
							td --layout-sidebar-bg
							td var(--background-color)
							td Background color of the aside container.
						tr
							td --layout-content-bg
							td var(--background-color-light)
							td Background color of the main content area.

			KPanel
				template(#header) Architectural Guide: Multi-Layouts & Preset State Behavior
				p.api-description Key architectural concepts when customizing layouts and presets in Katlux.
				
				h4 1. Switching Subcomponents Inside KLayout
				p If your application or custom preset requires radically different layouts (e.g. Standard, Dashboard with dual panels, and Fullscreen Canvas), you can create subcomponents inside your preset and switch between them dynamically in `KLayout.vue`:
				CodeBlock
					pre(v-pre).
						// presets/custom-preset/components/KLayout/KLayout.vue
						&lt;script setup lang="ts"&gt;
						import { computed } from 'vue'
						import { useRoute } from '#app'
						import LayoutStandard from './structures/LayoutStandard.vue'
						import LayoutDashboard from './structures/LayoutDashboard.vue'
						import LayoutCanvas from './structures/LayoutCanvas.vue'

						const props = defineProps&lt;{ structure?: string }&gt;()
						const route = useRoute()

						const activeComponent = computed(() =&gt; {
						  const mode = props.structure || route.meta.layoutStructure
						  if (mode === 'dashboard') return LayoutDashboard
						  if (mode === 'canvas') return LayoutCanvas
						  return LayoutStandard
						})
						&lt;/script&gt;

						&lt;template&gt;
						  &lt;component :is="activeComponent"&gt;
						    &lt;template v-for="(_, slot) in $slots" #[slot]="scope"&gt;
						      &lt;slot :name="slot" v-bind="scope" /&gt;
						    &lt;/template&gt;
						  &lt;/component&gt;
						&lt;/template&gt;

				h4 2. State Reset Behavior on Structural Preset Swaps
				p In Vue 3, when a parent component's template is swapped via dynamic `:is="presetComponent"` (as happens when switching presets if a preset overrides a structural container component like `KLayout`, `KPanel`, or `KGrid`), Vue unmounts the previous template instance and mounts the new one.
				p
					strong Why State Resets: 
					| Any internal reactive state local to slotted children (such as local `ref()`, active tab indices, or datatable row selections) will naturally reset when the enclosing container component is unmounted and recreated.
				p
					strong State Persistence Strategy: 
					| If an application requires component state to survive structural preset changes, that state should be maintained in an external state management store (such as 
					code Pinia
					|  or Nuxt's 
					code useState()
					| ) rather than solely within ephemeral local component refs.
</template>

<script lang="ts" setup>
// Showcase documentation page for KLayout
</script>

<style lang="scss" scoped>
.layout-preview-box {
	border: 1px dashed var(--border-color-medium, #cbd5e1);
	border-radius: var(--border-radius-md, 8px);
	overflow: hidden;
	height: 320px;
	position: relative;
	background-color: var(--background-color, #ffffff);

	:deep(.KLayout) {
		min-height: 100%;
		height: 100%;
	}
}

.mock-header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 10px 16px;
	background-color: var(--button-bg-primary, #1565c0);
	color: #ffffff;
	font-size: 0.9rem;
	font-weight: 500;

	.brand {
		font-weight: 700;
	}

	.nav-links {
		font-size: 0.8rem;
		opacity: 0.9;
	}
}

.mock-aside {
	padding: 12px;
	display: flex;
	flex-direction: column;
	gap: 8px;
	font-size: 0.85rem;
	border-right: 1px solid var(--border-color-light, #e2e8f0);

	.aside-item {
		padding: 6px 8px;
		border-radius: 4px;
		cursor: pointer;
		&:hover {
			background-color: var(--neutral-100, #f1f5f9);
		}
	}
}

.mock-main {
	padding: 16px;
	font-size: 0.85rem;

	h3 {
		margin-top: 0;
		margin-bottom: 6px;
		font-size: 1rem;
	}

	&.full-width {
		background-color: var(--neutral-50, #f8fafc);
	}
}

.mock-footer {
	padding: 8px 16px;
	font-size: 0.75rem;
	text-align: center;
	color: var(--font-color-secondary, #64748b);
	border-top: 1px solid var(--border-color-light, #e2e8f0);
	background-color: var(--neutral-50, #f8fafc);
}

.mock-info-card {
	padding: 20px;
	font-size: 0.9rem;
	line-height: 1.5;
	color: var(--font-color, #1e293b);
}
</style>
