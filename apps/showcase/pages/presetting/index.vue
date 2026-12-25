<template lang="pug">
.presetting-landing
	h1 Presetting
	p.api-description Katlux Presetting lets you define the entire visual identity of your component library without touching markup. Presets are declared once in #[code app.config.ts] and applied globally — every #[code K*] component reads from the active preset automatically.

	KGrid(direction="column" gap="lg")
		section
			h2.section-title Description
			KGrid(gap="lg")
				KPanel
					template(#header) 🎨 Unified Preset Architecture
					p A preset is a named visual configuration controlling CSS custom properties, typography, spacing, and border-radius tokens for Katlux components. Katlux does #[strong not] differentiate between "Token Presets" and "Structural Template Presets" — #[strong any preset can be token-only] (pure CSS variables), template-only, or both.
				KPanel
					template(#header) 📦 Available Presets
					p Katlux has the following ready-to-use presets:
					ul
						li #[code default] — A clean, neutral design system built into the toolkit.
						li #[code modern] — A polished, opinionated theme installable via npm (#[code @katlux/preset-modern]).
						li #[code dark] — A sleek, dark mode token preset installable via npm (#[code @katlux/preset-dark]).
				KPanel
					template(#header) 🛠 Custom Presets & Scaffolding
					p Developers can easily scaffold custom presets using the toolkit CLI:
					CodeBlock(lang="bash")
						pre.
							npx @katlux/toolkit@alpha create-preset cyber-brand --base=modern
					p.api-description When inheriting from a base preset, no files are copied — Katlux handles fallback dynamically via priority cascade.
				KPanel
					template(#header) 💡 Use Cases
					p Presets are extremely powerful for:
					ul
						li #[strong SaaS Branding:] Programmatically swap presets per-tenant to match their brand colors and typography.
						li #[strong White Label Applications:] Create generic applications that can be instantly re-themed for different clients without duplicating the codebase.

		KPanel
			template(#header) Installation
			p To use an official preset such as #[code modern], install the preset package alongside the toolkit:
			CodeBlock(lang="bash")
				pre.
					npm install @katlux/preset-modern@alpha
			p.api-description Then register the preset in #[code nuxt.config.ts] (it will automatically install and register #[code @katlux/toolkit]):
			CodeBlock(lang="typescript")
				pre.
					// nuxt.config.ts
					export default defineNuxtConfig({
					    modules: [
					        '@katlux/preset-modern'
					    ]
					})

		KPanel
			template(#header) Usage — Activating a Preset
			p Declare the list of available presets and set the active one in #[code app.config.ts]. You can set #[code activePreset] as a single string or an array of strings to enable multiple presets simultaneously.
			p.api-description When passing an array, presets form a priority stack where the #[strong leftmost entry has highest priority]. Any missing component styles or tokens automatically fall back to presets to the right, and ultimately to #[code default].
			CodeBlock(lang="typescript")
				pre.
					// app.config.ts
					export default defineAppConfig({
					    katluxToolkit: {
					        presetList: [
					            { name: 'Default', value: 'default' },
					            { name: 'Modern',  value: 'modern'  },
					            { name: 'Dark',    value: 'dark'    },
					            { name: 'Cyber Brand', value: ['cyber-brand', 'modern'] }
					        ],
					        // Presets cascade: cyber-brand overrides modern, then falls back to default
					        activePreset: ['cyber-brand', 'modern']
					    }
					})
			p.api-description All #[code K*] components automatically pick up the active preset(s). You can switch presets at runtime using the #[code useTemplate()] composable or by mutating the app config.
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
