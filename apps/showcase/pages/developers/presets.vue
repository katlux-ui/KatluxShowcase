<template lang="pug">
.page-developers-presets
	.header-section
		h1 Katlux Presets Development
		p.lead Theme architecture, design tokens, and CSS/SCSS styling presets for Katlux UI applications.

	.github-banner
		.banner-item
			strong Repository:
			a(href="https://github.com/katlux-ui/KatluxShowcase" target="_blank" rel="noopener") https://github.com/katlux-ui/KatluxShowcase
		.banner-item
			strong Monorepo Path:
			code packages/katlux-preset-modern
		.banner-item
			strong Package Name:
			code @katlux/preset-modern

	KTabs
		KTabItem(title="Setup & Compilation" :isOpen="true")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) 1. Clone Monorepo
					p Clone the KatluxShowcase monorepo repository:
					CodeBlock(lang="bash")
						pre.
							git clone https://github.com/katlux-ui/KatluxShowcase.git
							cd KatluxShowcase

				KPanel
					template(#header) 2. Install & Build Preset SCSS
					p Install workspace dependencies and compile preset SCSS into distribution CSS:
					CodeBlock(lang="bash")
						pre.
							npm install
							cd packages/katlux-preset-modern
							npm run build

		KTabItem(title="Preset Tokens & Structure")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) Design Token Architecture
					p Katlux presets define standard CSS custom properties used across all components:
					ul.guideline-list
						li #[strong Colors:] Primary, secondary, surface, border, and status state colors (HSL/HEX tokens).
						li #[strong Typography:] Font families, font sizes, line heights, and font weights.
						li #[strong Spacing & Layout:] Padding, margin, gap utilities, and header/sidebar dimensions.
						li #[strong Radii & Shadows:] Border radius variants (sm, md, lg, xl, full) and elevation shadow scales.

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
							└── tsconfig.json

		KTabItem(title="Creating a Custom Preset")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) 1. Define Design Token Overrides
					p Create a custom SCSS preset entrypoint overriding root CSS variables:
					CodeBlock(lang="scss")
						pre.
							:root {
								--color-primary-500: #6366f1;
								--font-family-body: 'Inter', sans-serif;
								--border-radius-md: 10px;
							}

				KPanel
					template(#header) 2. Register Preset in Nuxt Application
					p Add your preset to #[code app.config.ts] and #[code nuxt.config.ts]:
					CodeBlock(lang="typescript")
						pre.
							export default defineAppConfig({
								katluxToolkit: {
									presetList: [
										{ name: 'Custom Theme', value: 'custom-theme' }
									],
									activePreset: 'custom-theme'
								}
							})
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

	.github-banner {
		background-color: var(--info-color-light, #eff6ff);
		border: 1px solid var(--border-color-medium, #dbeafe);
		border-left: 4px solid var(--info-color, #3b82f6);
		padding: 1.25rem 1.5rem;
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

			a {
				color: var(--color-primary-600, #2563eb);
				text-decoration: none;
				font-weight: 500;

				&:hover {
					text-decoration: underline;
				}
			}

			code {
				background-color: #ffffff;
				padding: 0.2rem 0.5rem;
				border-radius: 4px;
				font-family: var(--font-family-mono, monospace);
				color: #1e40af;
			}
		}
	}

	.guideline-list {
		margin-left: 1.25rem;
		line-height: 1.7;

		li {
			margin-bottom: 0.5rem;
		}

		code {
			background-color: var(--background-color-medium, #f3f4f6);
			padding: 0.2rem 0.4rem;
			border-radius: 4px;
			font-family: var(--font-family-mono, monospace);
			font-size: 0.9em;
		}
	}
}
</style>
