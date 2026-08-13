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
							└── tsconfig.json

		KTabItem(title="Compilation & Custom Presets")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) SCSS Compilation
					p Compile SCSS files into pre-built CSS distribution bundles:
					CodeBlock(lang="bash")
						pre.
							# Run inside packages/katlux-preset-modern:
							npm run build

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
