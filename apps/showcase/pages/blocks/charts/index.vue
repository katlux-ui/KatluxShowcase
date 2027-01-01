<template lang="pug">
.charts-index
	h1 Charts Components
	p A suite of interactive, data-provider-driven chart components with zoom, pan, tooltip, and export.

	.provider-notice
		strong 💡 DataProvider Integration Architecture:
		span  Charts automatically fetch the full unpaginated dataset from server DataProviders (e.g. <code>CFlatServerDataProvider</code>, <code>CAPIFlatServerDataProvider</code>, <code>CTreeServerDataProvider</code>, <code>CAPITreeServerDataProvider</code>) via <code>provider.fetchAll()</code> without modifying active table pagination; pass <code>:fetch-all="false"</code> to opt out and render paginated data only. <code>useChartData</code> coordinates with provider filter/sort debouncing, cancels stale in-flight requests, and surfaces <code>loading</code> and <code>error</code> states (with a built-in retryable error alert, <code>#error</code> slot, and <code>@error</code> event). All chart components also expose <code>*.global.vue</code> wrappers using <code>usePresetComponent()</code>, so presets can customize both tokens and full component templates via <code>registerPresetComponents()</code>. For large datasets, developers can also use streaming/chunked data providers (<code>batchSize</code>) with reactive per-chunk rendering (see <nuxt-link to="/blocks/charts/line">Line Chart</nuxt-link>) or pre-grouped series; progressive zoom-in detail loading and dynamic grouping are planned for a future release.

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
	p { color: var(--font-color-secondary); margin-bottom: 1.5rem; }

	.provider-notice {
		background: var(--bg-color-elevated, #f8f9fa);
		border-left: 4px solid var(--primary-500, #3b82f6);
		padding: 1rem 1.25rem;
		border-radius: 6px;
		margin-bottom: 2rem;
		font-size: 0.9rem;
		line-height: 1.5;
		color: var(--text-color, #1f2937);
		code {
			background: var(--bg-color-sunken, rgba(0, 0, 0, 0.06));
			padding: 0.15rem 0.35rem;
			border-radius: 4px;
			font-size: 0.85em;
		}
	}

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
