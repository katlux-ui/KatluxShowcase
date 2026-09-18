<template lang="pug">
.directives-page
	h1 Directives
	p.description Available Vue directives in the KatluxToolkit
	
	.directives-grid
		.directive-card
			h3 Click Outside
			p Detects clicks outside of an element and triggers a callback function
			.directive-features
				span.feature Global registration
				span.feature TypeScript support
				span.feature Memory management
			NuxtLink.directive-link(to="/directives/click-outside") View Example
		
		.directive-card
			h3 Validation
			p Form validation directives for input fields
			.directive-features
				span.feature Form validation
				span.feature Error handling
			NuxtLink.directive-link(to="/directives/validation") View Example
</template>

<script setup lang="ts">
	// No additional logic needed for this index page
</script>

<style lang="scss" scoped>
	.directives-page {
		padding: 20px;
		max-width: 1000px;
		margin: 0 auto;
	}

	.description {
		color: var(--font-color-secondary);
		margin-bottom: 40px;
		font-size: 16px;
	}

	.directives-grid {
		display: grid;
		grid-preset-columns: repeat(auto-fit, minmax(300px, 1fr));
		gap: 20px;
	}

	.directive-card {
		padding: 25px;
		border: 1px solid var(--border-color-light);
		border-radius: 8px;
		background: var(--panel-bg-default, var(--background-color-light));
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
		transition: transform 0.2s ease, box-shadow 0.2s ease;

		&:hover {
			transform: translateY(-2px);
			box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15);
		}

		h3 {
			margin-top: 0;
			margin-bottom: 10px;
			color: var(--font-color-heading);
			font-size: 20px;
		}

		p {
			color: var(--font-color-primary);
			margin-bottom: 15px;
			line-height: 1.5;
		}
	}

	.directive-features {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-bottom: 20px;

		.feature {
			background: #e9ecef;
			color: #495057;
			padding: 4px 8px;
			border-radius: 4px;
			font-size: 12px;
			font-weight: 500;
		}
	}

	.directive-link {
		display: inline-block;
		padding: 10px 20px;
		background: #007bff;
		color: white;
		text-decoration: none;
		border-radius: 4px;
		font-weight: 500;
		transition: background-color 0.2s ease;

		&:hover {
			background: #0056b3;
		}
	}
</style>
