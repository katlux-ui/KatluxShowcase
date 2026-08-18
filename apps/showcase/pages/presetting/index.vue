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
					template(#header) 📦 Available Presets
					p Katlux has the following ready-to-use presets:
					ul
						li #[code default] — A clean, neutral design system built into the toolkit.
						li #[code modern] — A polished, opinionated theme installable via npm (#[code @katlux/preset-modern]).
						li #[code dark] — A sleek, dark mode theme installable via npm (#[code @katlux/preset-dark]).
				KPanel
					template(#header) 🛠 Custom Presets
					p A developer may install existing preset packages, but they also can build their own custom presets directly within their application or publish them on npm to use across multiple projects.
				KPanel
					template(#header) 💡 Use Cases
					p Presets are extremely powerful for:
					ul
						li #[strong SaaS Branding:] Programmatically swap presets per-tenant to match their brand colors and typography.
						li #[strong White Label Applications:] Create generic applications that can be instantly re-themed for different clients without duplicating the codebase.

		KPanel
			template(#header) Installation
			p To use a built-in preset such as #[code modern], install the preset package alongside the toolkit:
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
			p.api-description When passing an array, presets cascade from left to right. The rightmost preset overrides the previous ones, and any missing component styles will gracefully fall back to earlier presets in the chain.
			CodeBlock(lang="typescript")
				pre.
					// app.config.ts
					export default defineAppConfig({
					    katluxToolkit: {
					        presetList: [
					            { name: 'Default', value: 'default' },
					            { name: 'Modern',  value: 'modern'  },
					            { name: 'Dark',    value: 'dark'    },
					            { name: 'Custom',  value: 'custom-preset' }
					        ],
					        // Presets cascade: custom-preset overrides dark, which overrides modern
					        activePreset: ['modern', 'dark', 'custom-preset']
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
