<template lang="pug">
.preset-docs
	h1 Design Tokens
	p This page lists all the standard CSS variables (Design Tokens) available in KatluxToolkit. These variables should be implemented in your preset's `css-variables.scss` file.

	.token-section(v-for="section in tokenSections" :key="section.title")
		h2 {{ section.title }}
		.token-grid
			.token-card(v-for="token in section.tokens" :key="token.name")
				.token-info
					code {{ token.name }}
					p.token-description {{ token.description }}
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
						:style="{ borderRadius: `var(${token.name})`, width: '40px', height: '40px', border: '2px solid var(--primary-500)' }"
					)

</template>

<script lang="ts" setup>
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
			{ name: '--accent-500', type: 'color', description: 'Main accent color' },
			{ name: '--accent-900', type: 'color', description: 'Darkest accent shade' }
		]
	},
	{
		title: 'Neutral Colors',
		tokens: [
			{ name: '--neutral-50', type: 'color', description: 'Near-white neutral' },
			{ name: '--neutral-300', type: 'color', description: 'Light neutral' },
			{ name: '--neutral-500', type: 'color', description: 'Mid neutral' },
			{ name: '--neutral-700', type: 'color', description: 'Dark neutral' },
			{ name: '--neutral-900', type: 'color', description: 'Near-black neutral' }
		]
	},
	{
		title: 'Semantic Colors',
		tokens: [
			{ name: '--success-color', type: 'color', description: 'Status: Success' },
			{ name: '--warning-color', type: 'color', description: 'Status: Warning' },
			{ name: '--error-color', type: 'color', description: 'Status: Error' },
			{ name: '--info-color', type: 'color', description: 'Status: Info' }
		]
	},
	{
		title: 'Typography',
		tokens: [
			{ name: '--font-family', type: 'text', description: 'Primary font stack' },
			{ name: '--font-size-sm', type: 'font-size', description: 'Small text (12px default)' },
			{ name: '--font-size-md', type: 'font-size', description: 'Body text (14px default)' },
			{ name: '--font-size-lg', type: 'font-size', description: 'Subtitle text (16px default)' },
			{ name: '--font-size-xl', type: 'font-size', description: 'Heading text (18px default)' }
		]
	},
	{
		title: 'Layout & Spacing',
		tokens: [
			{ name: '--layout-header-height', type: 'spacing', description: 'Global header height' },
			{ name: '--layout-sidebar-width', type: 'spacing', description: 'Sidebar menu width' },
			{ name: '--gap-sm', type: 'spacing', description: 'Small component gap' },
			{ name: '--gap-md', type: 'spacing', description: 'Standard grid gap' }
		]
	},
	{
		title: 'Borders & Shadows',
		tokens: [
			{ name: '--border-radius-sm', type: 'radius', description: 'Small radius for inputs' },
			{ name: '--border-radius-md', type: 'radius', description: 'Standard radius for cards' },
			{ name: '--shadow-md', type: 'text', description: 'Standard elevation shadow' }
		]
	},
	{
		title: 'Inputs',
		tokens: [
			{ name: '--input-border', type: 'text', description: 'Standard input border' },
			{ name: '--input-border-radius', type: 'radius', description: 'Input corner rounding' },
			{ name: '--input-focus-border-color', type: 'color', description: 'Border color on focus' },
			{ name: '--input-button-bg', type: 'color', description: 'Background for input-like buttons' }
		]
	},
	{
		title: 'Tables',
		tokens: [
			{ name: '--table-header-bg', type: 'color', description: 'Header background' },
			{ name: '--table-border-color', type: 'color', description: 'Row separator color' },
			{ name: '--table-row-hover', type: 'color', description: 'Background on hover' }
		]
	},
	{
		title: 'Checkboxes',
		tokens: [
			{ name: '--checkbox-bg', type: 'color', description: 'Unchecked background' },
			{ name: '--checkbox-checked-bg', type: 'color', description: 'Checked background' },
			{ name: '--checkbox-border-color', type: 'color', description: 'Border color' }
		]
	}
]

</script>

<style lang="scss" scoped>
.token-grid {
	display: grid;
	grid-preset-columns: repeat(auto-fill, minmax(300px, 1fr));
	gap: 20px;
	margin-top: 1rem;
}

.token-card {
	display: flex;
	justify-content: space-between;
	align-items: center;
	padding: 15px;
	background: var(--background-color);
	border: 1px solid var(--border-color-light);
	border-radius: var(--border-radius-md);
	
	.token-info {
		flex: 1;
		:not(pre) > code {
			font-size: 13px;
			color: var(--primary-500);
		}
		.token-description {
			margin: 5px 0 0 0;
			font-size: 12px;
			color: var(--font-color-secondary);
		}
	}

	.token-preview {
		width: 60px;
		display: flex;
		justify-content: flex-end;
		align-items: center;

		.color-preview {
			width: 30px;
			height: 30px;
			border-radius: 4px;
			border: 1px solid var(--border-color-light);
		}
		
		.spacing-preview {
			background-color: var(--primary-300);
		}
		
		.text-preview {
			font-weight: bold;
			color: var(--font-color-primary);
		}
	}
}

.token-section {
	margin-bottom: 3rem;
}
</style>
