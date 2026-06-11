<template lang="pug">
.presetting-landing
	h1 Presetting
	p.api-description Katlux Presetting lets you define the entire visual identity of your component library without touching markup. Presets are declared once in #[code app.config.ts] and applied globally — every #[code K*] component reads from the active preset automatically.

	KGrid(direction="column" gap="lg")
		section
			h2.section-title Description
			KGrid(gap="lg")
				KPanel
					template(#header) 🎨 What is a Preset?
					p A preset is a named visual configuration that controls the CSS Custom Properties, typography, spacing, and border-radius tokens for every Katlux component. Switching presets at runtime re-themes the entire application instantly.
				KPanel
					template(#header) 📦 Built-in Presets
					p Katlux ships with two ready-to-use presets:
					ul
						li #[code default] — A clean, neutral design system.
						li #[code modern] — A polished, opinionated theme from the #[code @katlux/preset-modern] package.
				KPanel
					template(#header) 🛠 Custom Presets
					p You can create your own preset by defining a folder of SCSS files following the Katlux preset contract, registering it in #[code nuxt.config.ts], and listing it in #[code app.config.ts].

		KPanel
			template(#header) Installation
			p To use a built-in preset such as #[code modern], install the preset package alongside the toolkit:
			CodeBlock(lang="bash")
				pre.
					npm install @katlux/toolkit @katlux/preset-modern
			p.api-description Then register both as Nuxt modules and add the style alias so Vite resolves precompiled CSS:
			CodeBlock(lang="typescript")
				pre.
					// nuxt.config.ts
					export default defineNuxtConfig({
					    modules: [
					        '@katlux/toolkit',
					        '@katlux/preset-modern',
					        // Remap SCSS imports to the compiled CSS counterpart
					        (_, nuxt) => {
					            nuxt.hook('app:resolve', () => {
					                nuxt.options.css = nuxt.options.css.map(path =>
					                    path.includes('@katlux/preset-modern')
					                        ? path.replace('.scss', '.css')
					                        : path
					                )
					            })
					        }
					    ],
					    vite: {
					        resolve: {
					            alias: {
					                '@katlux/preset-modern/dist/runtime/assets/scss/index.scss':
					                    '@katlux/preset-modern/dist/runtime/assets/scss/index.css'
					            }
					        }
					    }
					})

		KPanel
			template(#header) Usage — Activating a Preset
			p Declare the list of available presets and set the active one in #[code app.config.ts]:
			CodeBlock(lang="typescript")
				pre.
					// app.config.ts
					export default defineAppConfig({
					    katluxToolkit: {
					        presetList: [
					            { name: 'Default', value: 'default' },
					            { name: 'Modern',  value: 'modern'  }
					        ],
					        activePreset: 'modern'
					    }
					})
			p.api-description All #[code K*] components automatically pick up the active preset. You can switch presets at runtime using the #[code useTemplate()] composable or by mutating the app config.
</template>

<script lang="ts" setup>
// Presetting section landing page
</script>

<style lang="scss" scoped>
.presetting-landing {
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

	ul {
		margin: 0.5rem 0 1rem 1.5rem;
		line-height: 1.8;
	}
}
</style>
