<template lang="pug">
.page-developers-showcase
	.header-section
		h1 Katlux Showcase Development
		p.lead Guide for developing and testing Katlux UI components, providers, and presets directly within the Showcase project.

	.github-banner
		.banner-item
			strong Repository:
			a(href="https://github.com/katlux-ui/KatluxShowcase" target="_blank" rel="noopener") https://github.com/katlux-ui/KatluxShowcase
			span.opensource-note  (We will open source it soon)
		.banner-item
			strong Monorepo Path:
			code apps/showcase
		.banner-item
			strong Application:
			span KatluxShowcase (Nuxt 3)

	KTabs
		KTabItem(title="Setup & Development" :isOpen="true")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) 1. Clone Monorepo & Install
					p Clone the repository and install dependencies at the root level #[span.opensource-note (We will open source it soon)]:
					CodeBlock(lang="bash")
						pre.
							git clone https://github.com/katlux-ui/KatluxShowcase.git
							cd KatluxShowcase
							npm install

				KPanel
					template(#header) 2. Start Development Server
					p Run the local Nuxt development server with hot-module reloading:
					CodeBlock(lang="bash")
						pre.
							npm run dev

				KPanel
					template(#header) 3. Monorepo Package Integration
					p The Showcase application automatically imports local monorepo packages (#[code packages/katlux-toolkit], #[code packages/katlux-providers], #[code packages/katlux-preset-modern]). Any edits to components or providers take effect immediately.

		KTabItem(title="Adding Showcase Pages")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) 1. Create Showcase Page
					p Add a new Vue file under #[code apps/showcase/pages/]:
					CodeBlock(lang="vue")
						pre.
							&lt;template lang="pug"&gt;
							.page-my-component
								h1 My Component Showcase
								ShowcaseViewer
									template(#preview)
										KButton(type="primary") Demo
									template(#code)
										CodeBlock(lang="pug")
											pre.
												KButton(type="primary") Demo
							&lt;/template&gt;

				KPanel
					template(#header) 2. Register Navigation Menu
					p Add the page route entry to #[code apps/showcase/assets/data/navigation.json]:
					CodeBlock(lang="json")
						pre.
							{
								"label": "My Component",
								"path": "/components/mycomponent"
							}

		KTabItem(title="Monorepo Structure")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) Repository Directory Tree
					CodeBlock(lang="text")
						pre.
							KatluxShowcase/
							├── apps/
							│   └── showcase/              # Nuxt 3 Showcase App
							│       ├── assets/data/       # navigation.json
							│       ├── components/        # Layout & viewer components
							│       ├── pages/             # Showcase page routes
							│       └── nuxt.config.ts
							├── packages/
							│   ├── katlux-toolkit/        # @katlux/toolkit
							│   ├── katlux-providers/      # @katlux/providers
							│   ├── katlux-preset-modern/  # @katlux/preset-modern
							│   ├── katlux-block-charts/   # Block components
							│   └── katlux-block-ecommerce/
							├── package.json
							└── nuxt.config.ts
</template>

<script lang="ts" setup>
// Katlux Showcase Developer Guide
</script>

<style lang="scss" scoped>
.page-developers-showcase {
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
				color: var(--link-color, var(--primary-500, #2563eb));
				text-decoration: none;
				font-weight: 500;

				&:hover {
					text-decoration: underline;
					color: var(--link-hover-color, var(--primary-700, #1d4ed8));
				}
			}

			:not(pre) > code {
				background-color: var(--neutral-200);
				color: var(--font-color-primary);
				padding: 0.2rem 0.5rem;
				border-radius: 4px;
				font-family: var(--font-family-mono, monospace);
			}

			.opensource-note {
				font-size: 0.85rem;
				color: var(--font-color-secondary, #64748b);
				font-style: italic;
				margin-left: 0.5rem;
			}
		}
	}

	.opensource-note {
		font-size: 0.85rem;
		color: var(--font-color-secondary, #64748b);
		font-style: italic;
	}
}
</style>
