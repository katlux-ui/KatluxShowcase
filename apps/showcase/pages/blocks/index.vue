<template lang="pug">
.blocks-landing
	h1 Blocks
	p Select a block category to view complete, ready-to-use compositions.

	.category-grid
		nuxt-link.category-card(to="/blocks/charts")
			.card-icon 📈
			.card-content
				h3 Charts
				p Line, Bar, Pie, Heatmap and Scatter components with advanced interactions.
		nuxt-link.category-card(to="/blocks/ecommerce")
			.card-icon 🛒
			.card-content
				h3 E-commerce
				p Product lists, carts, filters and checkout flows.
</template>

<script lang="ts" setup>
// Landing page for blocks section
</script>

<style lang="scss" scoped>
.blocks-landing {
	padding: 2rem;
	max-width: 900px;
	margin: 0 auto;

	h1 { margin-bottom: 0.5rem; }
	p { color: var(--text-color-secondary, #6c757d); margin-bottom: 2.5rem; }

	.category-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
		gap: 2rem;
	}

	.category-card {
		display: flex;
		gap: 1.5rem;
		background: var(--bg-color-elevated, #fff);
		border: 1px solid var(--border-color-light, #e5e7eb);
		border-radius: 16px;
		padding: 2rem;
		text-decoration: none;
		color: inherit;
		transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);

		&:hover {
			transform: translateY(-4px);
			border-color: var(--color-primary-light, #a5b4fc);
			box-shadow: 0 12px 32px rgba(99, 102, 241, 0.08);

			.card-icon {
				background: var(--color-primary-light, #e0e7ff);
				transform: scale(1.1);
			}
		}

		.card-icon {
			font-size: 2.5rem;
			width: 72px;
			height: 72px;
			display: flex;
			align-items: center;
			justify-content: center;
			background: var(--bg-color-hover, #f3f4f6);
			border-radius: 14px;
			transition: all 0.3s ease;
		}

		.card-content {
			display: flex;
			flex-direction: column;
			justify-content: center;
			gap: 0.5rem;

			h3 { margin: 0; font-size: 1.25rem; font-weight: 700; color: var(--text-color-primary, #111827); }
			p { margin: 0; font-size: 0.95rem; line-height: 1.5; color: var(--text-secondary, #4b5563); }
		}
	}
}
</style>
