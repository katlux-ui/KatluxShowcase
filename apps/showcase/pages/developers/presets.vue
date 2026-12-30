<template lang="pug">
.page-developers-presets
	.header-section
		h1 Katlux Presets Development
		p.lead Theme architecture, design tokens, and CSS/SCSS styling presets for Katlux UI applications.

	.package-banner
		.banner-item
			strong Package:
			code @katlux/preset-modern
		.banner-item
			strong Target Path:
			code packages/katlux-preset-modern
		.banner-item
			strong Type:
			span SCSS & Theme Engine

	KTabs
		KTabItem(title="Tokens & Architecture" :isOpen="true")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) Design Token Architecture
					p Katlux presets define standard CSS custom properties used across all components:
					ul.guideline-list
						li #[strong Colors:] Primary, secondary, surface, border, and status state colors (HSL/HEX tokens).
						li #[strong Typography:] Font families, font sizes, line heights, and font weights.
						li #[strong Spacing & Layout:] Padding, margin, gap utilities, and header/sidebar dimensions.
						li #[strong Radii & Shadows:] Border radius variants (sm, md, lg, xl, full) and elevation shadow scales.
					.info-banner
						p For full monorepo environment setup and local dev commands, visit the #[NuxtLink(to="/developers/showcase") Katlux Showcase Development] guide.

				KPanel
					template(#header) Package Directory Structure
					CodeBlock(lang="text")
						pre.
							packages/katlux-preset-modern/
							├── src/
							│   ├── scss/
							│   │   ├── _tokens.scss     # CSS Custom Property definitions
							│   │   ├── _components.scss # Component style overrides
							│   │   └── index.scss       # Main SCSS barrel
							│   └── index.ts             # Preset module registration
							├── dist/                    # Compiled CSS runtime output
							├── package.json
							├── tsconfig.json
							└── types.ts                 # ModuleOptions & component prop/emit contracts

		KTabItem(title="Custom Presets & Scaffolding")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) Unified Preset Architecture
					p Katlux does #[strong not] differentiate between "Token Presets" and "Structural Template Presets". Any preset can be #[strong token-only] (defining only CSS custom properties in #[code assets/css-variables.scss] without overriding any component templates, like #[code @katlux/preset-dark]), or it can provide component overrides.
					p All presets follow the exact same architecture, directory conventions, and automatic cascading fallback resolution.

				KPanel
					template(#header) 1. Scaffold Preset via CLI
					p Scaffold a new preset using the Katlux Toolkit CLI:
					CodeBlock(lang="bash")
						pre.
							# Scaffolding based on an existing preset (e.g. 'modern'):
							npx @katlux/toolkit@alpha create-preset cyber-brand --base=modern

							# Scaffolding without a base preset (falls back directly to 'default'):
							npx @katlux/toolkit@alpha create-preset cyber-brand
					.info-banner
						p #[strong Zero-Copy Fallback Architecture:] When inheriting from a base preset via #[code --base], #[strong do not copy any files or components from the base preset]. Inheritance is handled dynamically via the multi-preset priority cascade in #[code createKatlux()] (Vue 3) or #[code app.config.ts] (Nuxt 3).

				KPanel
					template(#header) 2. Define Design Token Variables
					p Define tokens in #[code assets/css-variables.scss] under the space-separated attribute selector:
					CodeBlock(lang="scss")
						pre.
							[data-preset~="cyber-brand"] {
								--primary-500: #6366f1;
								--font-family-body: 'Inter', sans-serif;
								--border-radius-md: 10px;
							}

				KPanel
					template(#header) 3. Register Preset
					p Configure your preset using the exact same #[code katluxToolkit] object in Vue 3 or Nuxt 3:
					CodeBlock(lang="typescript")
						pre.
							// When based on another preset (multi-preset cascading configuration):
							export default defineAppConfig({
								katluxToolkit: {
									presetList: [
										{ name: 'Default', value: 'default' },
										{ name: 'Modern', value: 'modern' },
										{ name: 'Cyber Brand', value: ['cyber-brand', 'modern'] }
									],
									// cyber-brand overrides modern, and falls back to default
									activePreset: ['cyber-brand', 'modern']
								}
							})

							// When no base preset is provided (single preset direct fallback):
							export default defineAppConfig({
								katluxToolkit: {
									presetList: [
										{ name: 'Default', value: 'default' },
										{ name: 'Cyber Brand', value: 'cyber-brand' }
									],
									// Falls back directly to 'default'
									activePreset: 'cyber-brand'
								}
							})

				KPanel
					template(#header) 4. Overriding Data-Driven Components (Headless Logic &amp; useVirtualDataset)
					p When overriding complex data components (like #[code KDatatable] or #[code KDataIterator]) in a custom preset, never copy-paste virtual scroll math or caching algorithms. The headless wrappers (#[code useKDatatableLogic] and #[code useKDataIteratorLogic]) already own #[NuxtLink(to="/providers/composables/useVirtualDataset") useVirtualDataset] and forward presentational state and command handlers via #[code templateProps] (and for standalone custom virtual components, consume #[code useVirtualDataset] from #[code #toolkit/composables/useVirtualDataset]).
					p It provides seamless DOM viewport windowing, row delivery caching, selection bridging, and keyboard navigation directly inside your preset component.
					.info-banner
						p For full code recipes and prop contracts, see the #[NuxtLink(to="/presetting/starting/components") Adding Components to a Preset] documentation and the #[NuxtLink(to="/providers/composables/useVirtualDataset") useVirtualDataset Documentation].
</template>

<script lang="ts" setup>
// Katlux Presets Developer Guide
</script>

<style lang="scss" scoped>
.page-developers-presets {
	padding-bottom: var(--gap-lg, 2rem);

	.header-section {
		margin-bottom: 1.5rem;

		h1 {
			font-size: 2.2rem;
			font-weight: 700;
			margin-bottom: 0.5rem;
			color: var(--font-color-heading, #111827);
		}

		.lead {
			font-size: 1.1rem;
			color: var(--font-color-secondary, #4b5563);
			line-height: 1.6;
		}
	}

	.package-banner {
		background-color: var(--background-color-medium, #f8fafc);
		border: 1px solid var(--border-color-medium, #e2e8f0);
		border-left: 4px solid var(--color-primary-500, #3b82f6);
		padding: 1rem 1.25rem;
		border-radius: var(--border-radius-md, 8px);
		display: flex;
		flex-wrap: wrap;
		gap: 1.5rem;
		align-items: center;
		margin-bottom: 1.5rem;

		.banner-item {
			font-size: 0.95rem;

			strong {
				margin-right: 0.5rem;
				color: var(--font-color-heading, #1e293b);
			}

			:not(pre) > code {
				background-color: var(--neutral-200);
				color: var(--font-color-primary);
				padding: 0.2rem 0.5rem;
				border-radius: 4px;
				font-family: var(--font-family-mono, monospace);
			}
		}
	}

	.info-banner {
		background-color: var(--info-color-light, #eff6ff);
		border-left: 4px solid var(--info-color, #3b82f6);
		padding: 1rem 1.25rem;
		border-radius: var(--border-radius-md, 8px);
		margin-top: 1rem;
		font-size: 0.95rem;

		a {
			color: var(--color-primary-600, #2563eb);
			font-weight: 600;
			text-decoration: none;

			&:hover {
				text-decoration: underline;
			}
		}
	}

	.guideline-list {
		margin-left: 1.25rem;
		line-height: 1.7;

		li {
			margin-bottom: 0.5rem;
		}

		:not(pre) > code {
			background-color: var(--neutral-200);
			color: var(--font-color-primary);
			padding: 0.2rem 0.4rem;
			border-radius: 4px;
			font-family: var(--font-family-mono, monospace);
			font-size: 0.9em;
		}
	}
}
</style>
