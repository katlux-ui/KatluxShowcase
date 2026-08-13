<template lang="pug">
.page-developers-toolkit
	.header-section
		h1 Katlux Toolkit Development
		p.lead Core UI component library and Nuxt 3 module powering Katlux UI.

	.package-banner
		.banner-item
			strong Package:
			code @katlux/toolkit
		.banner-item
			strong Target Path:
			code packages/katlux-toolkit
		.banner-item
			strong Type:
			span Nuxt 3 Module & Component Library

	KTabs
		KTabItem(title="Overview & Usage" :isOpen="true")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) Module Description
					p The #[code @katlux/toolkit] package provides essential UI components (#[code KButton], #[code KGrid], #[code KPanel], #[code KTabs], #[code KCombobox], etc.), custom Vue directives, and utility hooks.
					.info-banner
						p For full monorepo environment setup and local dev commands, visit the #[NuxtLink(to="/developers/showcase") Katlux Showcase Development] guide.

				KPanel
					template(#header) Build & Package Output
					p Build the toolkit distribution output:
					CodeBlock(lang="bash")
						pre.
							# Run inside packages/katlux-toolkit:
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

		KTabItem(title="Testing")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) Component & Unit Testing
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
