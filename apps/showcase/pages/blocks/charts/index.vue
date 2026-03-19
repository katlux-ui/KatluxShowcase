<template lang="pug">
.charts-index
	h1 Charts Components
	p A suite of interactive, data-provider-driven chart components with zoom, pan, tooltip, and export.

	.chart-grid
		nuxt-link.chart-card(to="/blocks/charts/line")
			.chart-icon 📈
			h3 Line Chart
			p Multi-series time series with zoom &amp; pan
		nuxt-link.chart-card(to="/blocks/charts/area")
			.chart-icon 🏔️
			h3 Area Chart
			p Filled areas with stacking support
		nuxt-link.chart-card(to="/blocks/charts/bar")
			.chart-icon 📊
			h3 Bar Chart
			p Clustered, stacked &amp; horizontal modes
		nuxt-link.chart-card(to="/blocks/charts/pie")
			.chart-icon 🥧
			h3 Pie / Donut
			p Animated arc segments
		nuxt-link.chart-card(to="/blocks/charts/scatter")
			.chart-icon 🔵
			h3 Scatter Chart
			p Bubble plot with variable point size
		nuxt-link.chart-card(to="/blocks/charts/heatmap")
			.chart-icon 🔥
			h3 Heat Map
			p SVG-based intensity grid
</template>

<style lang="scss" scoped>
.charts-index {
	padding: 2rem;
	max-width: 1100px;
	margin: 0 auto;

	h1 { margin-bottom: 0.5rem; }
	p { color: var(--text-color-secondary, #6c757d); margin-bottom: 2rem; }

	.chart-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
		gap: 1.5rem;
	}

	.chart-card {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: 0.5rem;
		background: var(--bg-color-elevated, #fff);
		border: 1px solid var(--border-color-light, #e5e7eb);
		border-radius: 12px;
		padding: 1.5rem;
		text-decoration: none;
		color: inherit;
		transition: transform 0.15s, box-shadow 0.15s;

		&:hover {
			transform: translateY(-3px);
			box-shadow: 0 8px 24px rgba(0, 0, 0, 0.1);
		}

		.chart-icon { font-size: 2.5rem; }
		h3 { margin: 0; font-size: 1rem; }
		p { font-size: 0.85rem; margin: 0; }
	}
}
</style>
