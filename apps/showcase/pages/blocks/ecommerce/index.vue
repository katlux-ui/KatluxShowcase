<template lang="pug">
.ecommerce-index
	h1 E-commerce Blocks
	p Ready-to-use compositions for building premium online stores, including product lists, filters, and carts. All components expose <code>*.global.vue</code> wrappers using <code>usePresetComponent()</code>, supporting both CSS token theming and full preset template overrides via <code>registerPresetComponents()</code>.

	.ecommerce-grid
		nuxt-link.ecommerce-card(to="/blocks/ecommerce/product-list")
			.ecommerce-icon 🛍️
			h3 Product List
			p Flexible grid and list layouts for displaying your products.
		
		.ecommerce-card.is-placeholder
			.ecommerce-icon 🛒
			h3 Cart & Checkout
			p (Coming Soon) Seamless shopping experience and secure checkout flows.
		
		.ecommerce-card.is-placeholder
			.ecommerce-icon 🔍
			h3 Product Filters
			p (Coming Soon) Powerful sidebar and top bar filtering systems.
</template>

<style lang="scss" scoped>
.ecommerce-index {
	padding: 2rem;
	max-width: 1100px;
	margin: 0 auto;

	h1 { margin-bottom: 0.5rem; }
	p { color: var(--font-color-secondary); margin-bottom: 2rem; }

	.ecommerce-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
		gap: 1.5rem;
	}

	.ecommerce-card {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: 0.5rem;
		background: var(--bg-color-elevated, #fff);
		border: 1px solid var(--border-color-light, #e5e7eb);
		border-radius: 12px;
		padding: 2rem;
		text-decoration: none;
		color: inherit;
		transition: all 0.2s ease;

		&:not(.is-placeholder):hover {
			transform: translateY(-4px);
			border-color: var(--color-primary-light, #a5b4fc);
			box-shadow: 0 12px 32px rgba(99, 102, 241, 0.08);

			.ecommerce-icon {
				transform: scale(1.1);
			}
		}

		&.is-placeholder {
			background: var(--neutral-100);
			border-style: dashed;
			cursor: default;
		}

		.ecommerce-icon { 
			font-size: 3rem; 
			margin-bottom: 0.5rem;
			transition: transform 0.3s ease;
		}

		h3 { margin: 0; font-size: 1.1rem; font-weight: 600; }
		p { font-size: 0.9rem; margin: 0; line-height: 1.4; color: var(--font-color-secondary); }
	}
}
</style>
