<template lang="pug">
.validation-showcase
	h1 Form Validation
	p.api-description Comprehensive form and input validation patterns in Katlux. Katlux form components feature native semantic validation states (#[code success], #[code warning], #[code error]) with custom feedback messaging (#[code validationText]), reactive computed rules, debounced async server checks, and full form submission handling.

	.schema-form-banner
		.banner-icon 🚀
		.banner-content
			strong Looking for Schema-Based Form Validation?
			p For enterprise forms with automatic state tracking (dirty, touched, submitting) and Zod / Standard Schema integration with zero boilerplate, use the #[NuxtLink.doc-link(to="/components/form") useKatluxForm Composable].

	KTabs
		KTabItem(title="Common Rules" :isOpen="true")
			ValidationCommonRulesTab
		KTabItem(title="Component Matrix")
			ValidationComponentMatrixTab
		KTabItem(title="Interactive Sandbox")
			ValidationInteractiveSandboxTab
		KTabItem(title="Async Server Validation")
			ValidationAsyncServerTab
		KTabItem(title="Full Form Submission")
			ValidationFullFormTab
		KTabItem(title="API Reference")
			ValidationApiReferenceTab
</template>

<script lang="ts" setup>
import ValidationCommonRulesTab from '~/components/examples/validation/ValidationCommonRulesTab.vue'
import ValidationComponentMatrixTab from '~/components/examples/validation/ValidationComponentMatrixTab.vue'
import ValidationInteractiveSandboxTab from '~/components/examples/validation/ValidationInteractiveSandboxTab.vue'
import ValidationAsyncServerTab from '~/components/examples/validation/ValidationAsyncServerTab.vue'
import ValidationFullFormTab from '~/components/examples/validation/ValidationFullFormTab.vue'
import ValidationApiReferenceTab from '~/components/examples/validation/ValidationApiReferenceTab.vue'
</script>

<style lang="scss" scoped>
.api-description {
	color: var(--font-color-secondary);
	margin-bottom: 2rem;
	font-size: 1rem;
	line-height: 1.6;

	code {
		background-color: var(--neutral-200);
		color: var(--font-color-primary);
		padding: 0.15rem 0.4rem;
		border-radius: var(--border-radius-sm);
		font-size: 0.9em;
	}
}

.schema-form-banner {
	display: flex;
	align-items: flex-start;
	gap: 0.75rem;
	margin: 1rem 0 1.5rem 0;
	padding: 1rem 1.25rem;
	background: var(--neutral-100);
	border: 1px solid var(--neutral-200);
	border-left: 4px solid var(--color-primary);
	border-radius: var(--border-radius-md);

	.banner-icon {
		font-size: 1.25rem;
		line-height: 1;
	}

	.banner-content {
		strong {
			display: block;
			font-size: 0.9rem;
			color: var(--font-color-primary);
			margin-bottom: 0.25rem;
		}

		p {
			margin: 0;
			font-size: 0.85rem;
			line-height: 1.5;
			color: var(--font-color-secondary);
		}

		.doc-link {
			color: var(--color-primary);
			font-weight: 600;
			text-decoration: underline;

			&:hover {
				opacity: 0.85;
			}
		}
	}
}
</style>
