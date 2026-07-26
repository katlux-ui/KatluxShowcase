<template lang="pug">
.page-developers-toolkit
	.header-section
		h1 Katlux Toolkit Development
		p.lead Core UI component library and Nuxt 3 module powering Katlux UI.

	.github-banner
		.banner-item
			strong Repository:
			a(href="https://github.com/katlux-ui/KatluxShowcase" target="_blank" rel="noopener") https://github.com/katlux-ui/KatluxShowcase
		.banner-item
			strong Monorepo Path:
			code packages/katlux-toolkit
		.banner-item
			strong Package Name:
			code @katlux/toolkit

	KTabs
		KTabItem(title="Setup & Development" :isOpen="true")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) 1. Clone Monorepo
					p Clone the KatluxShowcase monorepo repository:
					CodeBlock(lang="bash")
						pre.
							git clone https://github.com/katlux-ui/KatluxShowcase.git
							cd KatluxShowcase

				KPanel
					template(#header) 2. Install Dependencies
					p Install workspace dependencies:
					CodeBlock(lang="bash")
						pre.
							npm install

				KPanel
					template(#header) 3. Local Development Mode
					p Start the development server to develop components with hot-reloading:
					CodeBlock(lang="bash")
						pre.
							npm run dev

				KPanel
					template(#header) 4. Build Package
					p Build the toolkit package distribution output:
					CodeBlock(lang="bash")
						pre.
							cd packages/katlux-toolkit
							npm run build

		KTabItem(title="Architecture Guidelines")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) Directory Structure
					CodeBlock(lang="text")
						pre.
							packages/katlux-toolkit/
							├── src/
							│   ├── components/     # UI Vue Components (Pug + SCSS)
							│   ├── runtime/        # Nuxt module runtime plugin & assets
							│   ├── utils/          # Helper utilities & hooks
							│   └── module.ts       # Main Nuxt module entrypoint
							├── package.json
							└── tsconfig.json

				KPanel
					template(#header) Component Conventions
					ul.guideline-list
						li Components use Pug template syntax (#[code lang="pug"]) for clean structure.
						li Styles are written in SCSS and scoped, using Katlux CSS variable design tokens.
						li Interactive elements must have unique, descriptive IDs or standard prop configurations.
						li Auto-imports are configured via the Nuxt module definition in #[code module.ts].

		KTabItem(title="Testing & Build")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) Running Tests
					p Execute unit and component tests:
					CodeBlock(lang="bash")
						pre.
							npm run test
</template>

<script lang="ts" setup>
// Katlux Toolkit Developer Guide
</script>

<style lang="scss" scoped>
.page-developers-toolkit {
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
