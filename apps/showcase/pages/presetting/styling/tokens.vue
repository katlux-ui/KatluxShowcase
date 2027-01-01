<template lang="pug">
.preset-docs
	.active-preset-banner
		.banner-info
			span.banner-label Active Preset:
			span.badge.active-preset-badge {{ activePresetName }} ({{ activePresetKey }})
		p.banner-desc Below are all standard Katlux UI CSS custom properties and their live computed values for the currently active preset.

	h1 Design Tokens

	.override-guide
		h2 How to Override CSS Variables
		p You can override any Katlux UI design token globally within a preset, or locally for a specific component instance.

		h3 1. Global Preset Override
		p Redefine variables under the `[data-preset="preset-name"]` selector in your preset's `assets/scss/css-variables.scss`:
		CodeBlock(lang="scss")
			pre.
				/* presets/modern/assets/scss/css-variables.scss */
				[data-preset="modern"] {
				  --primary-500: #8b5cf6;       // Custom primary brand color
				  --border-radius-md: 12px;     // Custom card corner rounding
				  --input-bg: #f1f5f9;         // Custom form field background
				}

		h3 2. Component-Level Override
		p Scoped overrides can be applied directly to a CSS selector or component wrapper:
		CodeBlock(lang="scss")
			pre.
				/* Scoped component override */
				.custom-hero-card {
				  --panel-bg-default: #1e293b;
				  --font-color-primary: #ffffff;
				  --button-bg-primary: #ec4899;
				}

	.token-section(v-for="section in tokenSections" :key="section.title")
		h2 {{ section.title }}
		.token-grid
			.token-card(v-for="token in section.tokens" :key="token.name")
				.token-info
					code {{ token.name }}
					p.token-description {{ token.description }}
					span.token-computed-value {{ computedValues[token.name] || 'var(' + token.name + ')' }}
				.token-preview
					.color-preview(
						v-if="token.type === 'color'" 
						:style="{ backgroundColor: `var(${token.name})` }"
					)
					.text-preview(
						v-else-if="token.type === 'font-size'" 
						:style="{ fontSize: `var(${token.name})` }"
					) Aa
					.spacing-preview(
						v-else-if="token.type === 'spacing'" 
						:style="{ width: `var(${token.name})`, height: '10px' }"
					)
					.radius-preview(
						v-else-if="token.type === 'radius'" 
						:style="{ borderRadius: `var(${token.name})`, width: '36px', height: '36px', border: '2px solid var(--primary-500)' }"
					)
</template>

<script lang="ts" setup>
import { ref, computed, onMounted, watch, nextTick } from 'vue'

const appConfig = useAppConfig()

const activePresetKey = computed(() => {
	const raw = appConfig.katluxToolkit?.activePreset
	return Array.isArray(raw) ? raw.join(' -> ') : (raw || 'default')
})

const activePresetName = computed(() => {
	const raw = appConfig.katluxToolkit?.activePreset
	const list = appConfig.katluxToolkit?.presetList || []
	const found = list.find(p => JSON.stringify(p.value) === JSON.stringify(raw))
	if (found) return found.name
	if (Array.isArray(raw)) {
		return raw.map(k => {
			const item = list.find(p => p.value === k)
			return item ? item.name : k
		}).join(' over ')
	}
	return String(raw).toUpperCase()
})

const computedValues = ref<Record<string, string>>({})

const updateComputedValues = () => {
	if (typeof window === 'undefined') return
	const style = getComputedStyle(document.documentElement)
	const map: Record<string, string> = {}
	tokenSections.forEach(section => {
		section.tokens.forEach(token => {
			const val = style.getPropertyValue(token.name).trim()
			map[token.name] = val
		})
	})
	computedValues.value = map
}

watch(activePresetKey, () => {
	nextTick(updateComputedValues)
})

onMounted(() => {
	updateComputedValues()
	const observer = new MutationObserver(updateComputedValues)
	observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-preset'] })
})

const tokenSections = [
	{
		title: 'Primary Colors',
		tokens: [
			{ name: '--primary-100', type: 'color', description: 'Lightest primary shade' },
			{ name: '--primary-300', type: 'color', description: 'Light primary shade' },
			{ name: '--primary-500', type: 'color', description: 'Main primary color' },
			{ name: '--primary-700', type: 'color', description: 'Dark primary shade' },
			{ name: '--primary-900', type: 'color', description: 'Darkest primary shade' }
		]
	},
	{
		title: 'Accent Colors',
		tokens: [
			{ name: '--accent-100', type: 'color', description: 'Lightest accent shade' },
			{ name: '--accent-300', type: 'color', description: 'Light accent shade' },
			{ name: '--accent-500', type: 'color', description: 'Main accent color' },
			{ name: '--accent-700', type: 'color', description: 'Dark accent shade' },
			{ name: '--accent-900', type: 'color', description: 'Darkest accent shade' }
		]
	},
	{
		title: 'Neutral Colors',
		tokens: [
			{ name: '--neutral-50', type: 'color', description: 'Near-white neutral' },
			{ name: '--neutral-100', type: 'color', description: 'Lightest neutral border/bg' },
			{ name: '--neutral-200', type: 'color', description: 'Light neutral background' },
			{ name: '--neutral-300', type: 'color', description: 'Light-mid neutral' },
			{ name: '--neutral-400', type: 'color', description: 'Mid neutral' },
			{ name: '--neutral-500', type: 'color', description: 'Muted neutral text/border' },
			{ name: '--neutral-600', type: 'color', description: 'Dark-mid neutral' },
			{ name: '--neutral-700', type: 'color', description: 'Dark neutral' },
			{ name: '--neutral-800', type: 'color', description: 'Darker neutral background' },
			{ name: '--neutral-900', type: 'color', description: 'Near-black neutral' }
		]
	},
	{
		title: 'Extended Color Palettes',
		tokens: [
			{ name: '--yellow-100', type: 'color', description: 'Yellow shade 100' },
			{ name: '--yellow-300', type: 'color', description: 'Yellow shade 300' },
			{ name: '--yellow-500', type: 'color', description: 'Yellow shade 500' },
			{ name: '--yellow-700', type: 'color', description: 'Yellow shade 700' },
			{ name: '--yellow-900', type: 'color', description: 'Yellow shade 900' },
			{ name: '--red-100', type: 'color', description: 'Red shade 100' },
			{ name: '--red-300', type: 'color', description: 'Red shade 300' },
			{ name: '--red-500', type: 'color', description: 'Red shade 500' },
			{ name: '--red-700', type: 'color', description: 'Red shade 700' },
			{ name: '--red-900', type: 'color', description: 'Red shade 900' },
			{ name: '--blue-100', type: 'color', description: 'Blue shade 100' },
			{ name: '--blue-300', type: 'color', description: 'Blue shade 300' },
			{ name: '--blue-500', type: 'color', description: 'Blue shade 500' },
			{ name: '--blue-700', type: 'color', description: 'Blue shade 700' },
			{ name: '--blue-900', type: 'color', description: 'Blue shade 900' },
			{ name: '--pink-100', type: 'color', description: 'Pink shade 100' },
			{ name: '--pink-300', type: 'color', description: 'Pink shade 300' },
			{ name: '--pink-500', type: 'color', description: 'Pink shade 500' },
			{ name: '--pink-700', type: 'color', description: 'Pink shade 700' },
			{ name: '--pink-900', type: 'color', description: 'Pink shade 900' },
			{ name: '--cyan-100', type: 'color', description: 'Cyan shade 100' },
			{ name: '--cyan-300', type: 'color', description: 'Cyan shade 300' },
			{ name: '--cyan-500', type: 'color', description: 'Cyan shade 500' },
			{ name: '--cyan-700', type: 'color', description: 'Cyan shade 700' },
			{ name: '--cyan-900', type: 'color', description: 'Cyan shade 900' },
			{ name: '--green-100', type: 'color', description: 'Green shade 100' },
			{ name: '--green-300', type: 'color', description: 'Green shade 300' },
			{ name: '--green-500', type: 'color', description: 'Green shade 500' },
			{ name: '--green-700', type: 'color', description: 'Green shade 700' },
			{ name: '--green-900', type: 'color', description: 'Green shade 900' }
		]
	},
	{
		title: 'Semantic Status Colors',
		tokens: [
			{ name: '--success-color', type: 'color', description: 'Status: Success main' },
			{ name: '--success-color-light', type: 'color', description: 'Status: Success light' },
			{ name: '--warning-color', type: 'color', description: 'Status: Warning main' },
			{ name: '--warning-color-light', type: 'color', description: 'Status: Warning light' },
			{ name: '--error-color', type: 'color', description: 'Status: Error main' },
			{ name: '--error-color-light', type: 'color', description: 'Status: Error light' },
			{ name: '--info-color', type: 'color', description: 'Status: Info main' },
			{ name: '--info-color-light', type: 'color', description: 'Status: Info light' }
		]
	},
	{
		title: 'Font & Surface Colors',
		tokens: [
			{ name: '--font-color-primary', type: 'color', description: 'Main text color' },
			{ name: '--font-color-secondary', type: 'color', description: 'Muted text color' },
			{ name: '--font-color-heading', type: 'color', description: 'Title / Heading color' },
			{ name: '--font-color-light', type: 'color', description: 'Inverse light text color' },
			{ name: '--background-color', type: 'color', description: 'App root background' },
			{ name: '--background-color-light', type: 'color', description: 'Light surface background' },
			{ name: '--background-color-medium', type: 'color', description: 'Medium surface background' },
			{ name: '--background-color-dark', type: 'color', description: 'Dark surface background' },
			{ name: '--border-color-light', type: 'color', description: 'Light border color' },
			{ name: '--border-color-medium', type: 'color', description: 'Medium border color' },
			{ name: '--border-color-dark', type: 'color', description: 'Dark border color' }
		]
	},
	{
		title: 'Typography & Spacing',
		tokens: [
			{ name: '--font-family', type: 'text', description: 'Primary font stack' },
			{ name: '--font-family-mono', type: 'text', description: 'Monospace font stack' },
			{ name: '--font-size-xs', type: 'font-size', description: 'Extra small text size' },
			{ name: '--font-size-sm', type: 'font-size', description: 'Small text size' },
			{ name: '--font-size-md', type: 'font-size', description: 'Medium / Body font size' },
			{ name: '--font-size-lg', type: 'font-size', description: 'Large font size' },
			{ name: '--font-size-xl', type: 'font-size', description: 'Extra large font size' },
			{ name: '--font-weight-normal', type: 'text', description: 'Normal font weight' },
			{ name: '--font-weight-medium', type: 'text', description: 'Medium font weight' },
			{ name: '--font-weight-semibold', type: 'text', description: 'Semibold font weight' },
			{ name: '--font-weight-bold', type: 'text', description: 'Bold font weight' },
			{ name: '--gap-sm', type: 'spacing', description: 'Small gap spacing' },
			{ name: '--gap-md', type: 'spacing', description: 'Medium gap spacing' },
			{ name: '--gap-lg', type: 'spacing', description: 'Large gap spacing' },
			{ name: '--gap-xl', type: 'spacing', description: 'Extra large gap spacing' },
			{ name: '--grid-gap', type: 'spacing', description: 'Grid layout gap' },
			{ name: '--component-gap', type: 'spacing', description: 'Internal component gap' }
		]
	},
	{
		title: 'Radii & Elevation Shadows',
		tokens: [
			{ name: '--border-radius-sm', type: 'radius', description: 'Small border radius' },
			{ name: '--border-radius-md', type: 'radius', description: 'Medium border radius' },
			{ name: '--border-radius-lg', type: 'radius', description: 'Large border radius' },
			{ name: '--border-radius-xl', type: 'radius', description: 'Extra large border radius' },
			{ name: '--border-radius-full', type: 'radius', description: 'Full circular radius' },
			{ name: '--shadow-sm', type: 'text', description: 'Small elevation shadow' },
			{ name: '--shadow-md', type: 'text', description: 'Medium elevation shadow' },
			{ name: '--shadow-lg', type: 'text', description: 'Large elevation shadow' },
			{ name: '--shadow-xl', type: 'text', description: 'Extra large elevation shadow' }
		]
	},
	{
		title: 'Buttons & Controls',
		tokens: [
			{ name: '--button-bg-default', type: 'color', description: 'Default button background' },
			{ name: '--button-text-default', type: 'color', description: 'Default button text' },
			{ name: '--button-hover-bg-default', type: 'color', description: 'Default button hover background' },
			{ name: '--button-bg-primary', type: 'color', description: 'Primary button background' },
			{ name: '--button-text-primary', type: 'color', description: 'Primary button text' },
			{ name: '--button-hover-bg-primary', type: 'color', description: 'Primary button hover background' },
			{ name: '--button-bg-success', type: 'color', description: 'Success button background' },
			{ name: '--button-text-success', type: 'color', description: 'Success button text' },
			{ name: '--button-bg-warning', type: 'color', description: 'Warning button background' },
			{ name: '--button-text-warning', type: 'color', description: 'Warning button text' },
			{ name: '--button-bg-danger', type: 'color', description: 'Danger button background' },
			{ name: '--button-text-danger', type: 'color', description: 'Danger button text' },
			{ name: '--button-bg-info', type: 'color', description: 'Info button background' },
			{ name: '--button-text-info', type: 'color', description: 'Info button text' },
			{ name: '--button-bg-light', type: 'color', description: 'Light button background' },
			{ name: '--button-text-light', type: 'color', description: 'Light button text' },
			{ name: '--button-bg-dark', type: 'color', description: 'Dark button background' },
			{ name: '--button-text-dark', type: 'color', description: 'Dark button text' }
		]
	},
	{
		title: 'Panels & Modals',
		tokens: [
			{ name: '--panel-bg-default', type: 'color', description: 'Default panel container bg' },
			{ name: '--panel-header-bg-default', type: 'color', description: 'Default panel header bg' },
			{ name: '--panel-footer-bg-default', type: 'color', description: 'Default panel footer bg' },
			{ name: '--panel-bg-primary', type: 'color', description: 'Primary panel bg' },
			{ name: '--panel-bg-success', type: 'color', description: 'Success panel bg' },
			{ name: '--panel-bg-warning', type: 'color', description: 'Warning panel bg' },
			{ name: '--panel-bg-danger', type: 'color', description: 'Danger panel bg' },
			{ name: '--panel-bg-info', type: 'color', description: 'Info panel bg' },
			{ name: '--component-overlay-bg', type: 'color', description: 'Component-level loading overlay bg' },
			{ name: '--table-overlay-bg', type: 'color', description: 'Datatable loading overlay bg (defaults to component overlay)' },
			{ name: '--modal-overlay-bg', type: 'color', description: 'Modal backdrop overlay bg' }
		]
	},
	{
		title: 'Inputs & Form Elements',
		tokens: [
			{ name: '--input-bg', type: 'color', description: 'Form input background' },
			{ name: '--input-border-color', type: 'color', description: 'Input border color' },
			{ name: '--input-hover-border-color', type: 'color', description: 'Input hover border color' },
			{ name: '--input-focus-border-color', type: 'color', description: 'Input focus border color' },
			{ name: '--input-height', type: 'spacing', description: 'Standard input height' },
			{ name: '--input-min-width', type: 'spacing', description: 'Minimum responsive width for inputs' },
			{ name: '--input-button-bg', type: 'color', description: 'Input action button bg' },
			{ name: '--checkbox-bg', type: 'color', description: 'Unchecked checkbox bg' },
			{ name: '--checkbox-checked-bg', type: 'color', description: 'Checked checkbox bg' },
			{ name: '--checkbox-border-color', type: 'color', description: 'Checkbox border color' }
		]
	},
	{
		title: 'Tables',
		tokens: [
			{ name: '--table-border-color', type: 'color', description: 'Table border separator color' },
			{ name: '--table-header-bg', type: 'color', description: 'Table header row bg' },
			{ name: '--table-header-color', type: 'color', description: 'Table header text color' },
			{ name: '--table-row-bg', type: 'color', description: 'Table row background' },
			{ name: '--table-row-alt-bg', type: 'color', description: 'Alternating table row bg' },
			{ name: '--table-row-hover-bg', type: 'color', description: 'Table row hover background' },
			{ name: '--table-row-selected-bg', type: 'color', description: 'Selected table row bg' },
			{ name: '--table-row-text-color', type: 'color', description: 'Table row text color' }
		]
	},
	{
		title: 'Layout Structure',
		tokens: [
			{ name: '--layout-header-height', type: 'spacing', description: 'Global header height' },
			{ name: '--layout-header-bg', type: 'color', description: 'Global header background' },
			{ name: '--layout-sidebar-width', type: 'spacing', description: 'Sidebar navigation width' },
			{ name: '--layout-sidebar-bg', type: 'color', description: 'Sidebar navigation bg' },
			{ name: '--layout-content-bg', type: 'color', description: 'Main content area bg' }
		]
	},
	{
		title: 'Unified Component Surface & Interaction Tokens',
		tokens: [
			{ name: '--button-border-style', type: 'text', description: 'Button border style (default: solid)' },
			{ name: '--button-border-width', type: 'spacing', description: 'Button border width (supports 1–4 values)' },
			{ name: '--button-border-color', type: 'text', description: 'Optional button border color override (supports 4-sided bevels)' },
			{ name: '--button-active-border-color', type: 'text', description: 'Button border color when pressed (:active)' },
			{ name: '--button-shadow', type: 'text', description: 'Button resting box-shadow' },
			{ name: '--button-active-shadow', type: 'text', description: 'Button box-shadow when pressed (:active)' },
			{ name: '--button-active-transform', type: 'text', description: 'Button transform when pressed (:active)' },
			{ name: '--button-focus-outline', type: 'text', description: 'Button keyboard :focus-visible outline shorthand' },
			{ name: '--button-focus-outline-offset', type: 'spacing', description: 'Button keyboard :focus-visible outline offset' },
			{ name: '--panel-border-style', type: 'text', description: 'Panel border style (default: solid)' },
			{ name: '--panel-border-width', type: 'spacing', description: 'Panel border width (default: 1px)' },
			{ name: '--panel-border-color', type: 'text', description: 'Panel border color override (supports 4-sided bevels)' },
			{ name: '--panel-header-bg', type: 'text', description: 'Optional panel header background override (supports gradients)' },
			{ name: '--panel-header-color', type: 'color', description: 'Panel header foreground text color' },
			{ name: '--panel-backdrop-filter', type: 'text', description: 'Panel backdrop-filter (defaults to blur(var(--panel-blur)))' },
			{ name: '--input-shadow', type: 'text', description: 'Resting box-shadow on text inputs' }
		]
	}
]
</script>

<style lang="scss" scoped>
.active-preset-banner {
	background-color: var(--panel-header-bg-default);
	border: 1px solid var(--border-color-medium);
	border-left: 4px solid var(--primary-500);
	padding: 1.25rem 1.5rem;
	border-radius: var(--border-radius-md);
	margin-bottom: 2rem;

	.banner-info {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		margin-bottom: 0.4rem;

		.banner-label {
			font-weight: 600;
			font-size: 1.05rem;
			color: var(--font-color-heading);
		}

		.active-preset-badge {
			background-color: var(--primary-500);
			color: var(--button-text-primary, #ffffff);
			padding: 0.25rem 0.75rem;
			border-radius: var(--border-radius-full);
			font-weight: 600;
			font-size: 0.85rem;
			text-transform: capitalize;
		}
	}

	.banner-desc {
		font-size: 0.95rem;
		color: var(--font-color-secondary);
		margin: 0;
	}
}

.token-grid {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
	gap: 20px;
	margin-top: 1rem;
}

.token-card {
	display: flex;
	justify-content: space-between;
	align-items: flex-start;
	padding: 16px;
	background: var(--panel-bg-default);
	border: 1px solid var(--border-color-light);
	border-radius: var(--border-radius-md);
	gap: 12px;
	
	.token-info {
		flex: 1;
		min-width: 0;

		:not(pre) > code {
			font-size: 13px;
			color: var(--primary-500);
			word-break: break-all;
		}
		.token-description {
			margin: 4px 0 6px 0;
			font-size: 12px;
			color: var(--font-color-secondary);
			line-height: 1.4;
		}
		.token-computed-value {
			display: inline-block;
			font-family: var(--font-family-mono, monospace);
			font-size: 11px;
			background-color: var(--neutral-200);
			color: var(--font-color-primary);
			padding: 2px 6px;
			border-radius: 4px;
			max-width: 100%;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
	}

	.token-preview {
		width: 48px;
		display: flex;
		justify-content: flex-end;
		align-items: center;
		flex-shrink: 0;

		.color-preview {
			width: 32px;
			height: 32px;
			border-radius: var(--border-radius-sm);
			border: 1px solid var(--border-color-medium);
			box-shadow: var(--shadow-sm);
		}
		
		.spacing-preview {
			background-color: var(--primary-500);
			border-radius: 2px;
		}
		
		.text-preview {
			font-weight: bold;
			color: var(--font-color-primary);
			font-size: 1.1rem;
		}
	}
}

.override-guide {
	margin-bottom: 3rem;
	background-color: var(--panel-bg-default);
	border: 1px solid var(--border-color-light);
	padding: 1.5rem;
	border-radius: var(--border-radius-md);

	h2 {
		margin-top: 0;
		color: var(--font-color-heading);
		font-size: 1.4rem;
	}

	h3 {
		color: var(--font-color-heading);
		font-size: 1.1rem;
		margin-top: 1.5rem;
		margin-bottom: 0.5rem;
	}

	p {
		color: var(--font-color-secondary);
		font-size: 0.95rem;
		margin-bottom: 0.75rem;
	}
}

.token-section {
	margin-bottom: 3rem;

	h2 {
		color: var(--font-color-heading);
		font-size: 1.4rem;
		border-bottom: 1px solid var(--border-color-light);
		padding-bottom: 0.5rem;
	}
}
</style>
