<template lang="pug">
.page-developers-i18n
	.header-section
		h1 Katlux Toolkit i18n & Localization
		p.lead Learn how Katlux Toolkit components handle translations, zero-dependency fallbacks, and custom multi-language overrides.

	.package-banner
		.banner-item
			strong Feature:
			code Lightweight i18n
		.banner-item
			strong Composable:
			code useKatluxI18n()
		.banner-item
			strong Built-in LTR Locales:
			code 24 Languages
		.banner-item
			strong External i18n Required:
			span No (Optional)

	KTabs
		KTabItem(title="Multi-Language Overrides" :isOpen="true")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) Global & Multi-Language Configuration
					p Developers can override all component translation keys for any language in #[code createKatlux()] (Vue 3) or #[code app.config.ts] (Nuxt 3) without installing external dependencies:
					CodeBlock(lang="ts")
						pre.
							// Vue 3 (main.ts): pass katluxToolkit to createKatlux({ katluxToolkit })
							// Nuxt 3 (app.config.ts):
							export default defineAppConfig({
							  katluxToolkit: {
							    locale: 'de', // Default active locale when @nuxtjs/i18n is not present
							    translations: {
							      // German Language Overrides
							      de: {
							        'No result': 'Keine Ergebnisse gefunden',
							        'Select an action': 'Aktion auswählen',
							        'Apply': 'Anwenden',
							        'Dismiss': 'Schließen',
							        'Dialog Window': 'Dialogfenster'
							      },
							      // Spanish Language Overrides
							      es: {
							        'No result': 'No se encontraron resultados',
							        'Apply': 'Aplicar',
							        'Dismiss': 'Cerrar'
							      }
							    }
							  }
							})

				KPanel
					template(#header) Single-Language Flat Overrides
					p For single-language applications, flat key-value overrides are also supported directly in #[code createKatlux()] or #[code app.config.ts]:
					CodeBlock(lang="ts")
						pre.
							export default defineAppConfig({
							  katluxToolkit: {
							    translations: {
							      'No result': 'No records available',
							      'Select an action': 'Choose action'
							    }
							  }
							})

		KTabItem(title="Integration with vue-i18n & @nuxtjs/i18n")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) Automatic i18n Sync (Vue 3 &amp; Nuxt 3)
					p In #[strong Vue 3], register #[code vue-i18n] #[strong before] #[code createKatlux()] — Katlux auto-detects #[code $t] / #[code $i18n] from #[code app.config.globalProperties] (or pass #[code i18n: { t: i18n.global.t, locale: i18n.global.locale }] explicitly to #[code createKatlux()]).
					p In #[strong Nuxt 3], install #[code @nuxtjs/i18n] (declared before #[code @katlux/toolkit] in #[code modules]) and Katlux routes lookups to Nuxt's global #[code $t()] helper.
					p Simply add the standard Katlux keys to your locale files (e.g. #[code locales/de.json]):
					CodeBlock(lang="json")
						pre.
							{
							  "No result": "Keine Ergebnisse gefunden",
							  "Apply": "Anwenden",
							  "{count} items selected": "{count} Elemente ausgewählt",
							  "{count} items selected ({excluded} excluded)": "{count} Elemente ausgewählt ({excluded} ausgeschlossen)",
							  "All items selected": "Alle Elemente ausgewählt"
							}
		KTabItem(title="Built-in LTR Country Locales")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) 24 Built-in Official Country LTR Locales
					p Katlux Toolkit ships with 24 built-in official country LTR (Left-To-Right) locale dictionaries that work out-of-the-box when setting #[code locale] in #[code createKatlux()] (Vue 3) or #[code app.config.ts] (Nuxt 3):
					ul.guideline-list
						li #[code en] - English
						li #[code tr] - Turkish (Türkçe)
						li #[code es] - Spanish (Español)
						li #[code fr] - French (Français)
						li #[code de] - German (Deutsch)
						li #[code pt] - Portuguese (Português)
						li #[code it] - Italian (Italiano)
						li #[code nl] - Dutch (Nederlands)
						li #[code pl] - Polish (Polski)
						li #[code ru] - Russian (Русский)
						li #[code uk] - Ukrainian (Українська)
						li #[code zh] - Chinese (中文)
						li #[code ja] - Japanese (日本語)
						li #[code ko] - Korean (한국어)
						li #[code hi] - Hindi (हिन्दी)
						li #[code bn] - Bengali (বাংলা)
						li #[code id] - Indonesian (Bahasa Indonesia)
						li #[code vi] - Vietnamese (Tiếng Việt)
						li #[code th] - Thai (ไทย)
						li #[code sv] - Swedish (Svenska)
						li #[code da] - Danish (Dansk)
						li #[code fi] - Finnish (Suomi)
						li #[code cs] - Czech (Čeština)
						li #[code el] - Greek (Ελληνικά)

		KTabItem(title="Translation Key Reference")
			KGrid(direction="column" gap="lg")
				KPanel
					template(#header) Standard Katlux Translation Keys
					ul.guideline-list
						li #[code No result] - Default empty state in KDatatable
						li #[code No result found for filter] - Filtered empty state in KDatatable
						li #[code Select an action] - KBulkActions action picker placeholder
						li #[code Apply] - KBulkActions execute button label
						li #[code {count} items selected] - KBulkActions selection counter
						li #[code {count} items selected ({excluded} excluded)] - KBulkActions selection counter with excluded records
						li #[code All items selected] - Dataset-level select-all counter
						li #[code All items selected ({count} excluded)] - Dataset-level select-all counter with exclusions
						li #[code Actions] - KDatatable row actions column header
						li #[code Dismiss] - KAlert close button screen-reader label
						li #[code Dialog Window] - KModal ARIA label
						li #[code Clear input] - KTextbox clear button ARIA label
						li #[code Tab Navigation], #[code Scroll left], #[code Scroll right] - KTabs accessibility labels
</template>

<script lang="ts" setup>
// Katlux i18n Developer Guide Page
</script>

<style lang="scss" scoped>
.page-developers-i18n {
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
