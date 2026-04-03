<template lang="pug">
NuxtLink.KButton(v-if="isLink" :to="href" @click.prevent="onClick" :class="buttonClasses")
	span
		slot
	span.loading(v-if="loading")
button.KButton(v-else @click="onClick" :class="buttonClasses" :disabled="isDisabled")
	span
		slot
	span.loading(v-if="loading")
</template>

<script lang="ts" setup>
// Default template for KButton
defineProps<{
	isLink: boolean
	isDisabled: boolean
	buttonClasses: any
	onClick: () => void
	href?: string
	loading?: boolean
}>()
</script>

<style lang="scss" scoped>
@use "../../assets/scss/mixins.scss" as mixins;
.KButton {
	border-radius: var(--button-border-radius);
	font-weight: 400;
	cursor: pointer;
	transition: all 0.3s ease;
	border: 1px solid;
	display: inline-flex;
	gap: 10px;
	align-items: center;
	text-decoration: none;

	&:disabled {
		opacity: 0.5;
		cursor: not-allowed;
		pointer-events: none;
	}

	&.default {
		background-color: var(--neutral-900);
		border-color: var(--neutral-900);
		color: var(--font-color-light);
		.loading {
			@include mixins.loading-animation($size: 10px, $color: light);
		}
	}
	&.primary {
		background-color: var(--button-bg-primary);
		border-color: var(--button-bg-primary);
		color: var(--button-text-primary);
		.loading {
			@include mixins.loading-animation($size: 10px, $color: light);
		}
	}
	&.danger {
		background-color: var(--button-bg-danger);
		border-color: var(--button-bg-danger);
		color: var(--button-text-danger);
		.loading {
			@include mixins.loading-animation($size: 10px, $color: light);
		}
	}
	&.success {
		background-color: var(--button-bg-success);
		border-color: var(--button-bg-success);
		color: var(--button-text-success);
		.loading {
			@include mixins.loading-animation($size: 10px, $color: light);
		}
	}
	&.warning {
		background-color: var(--button-bg-warning);
		border-color: var(--button-bg-warning);
		color: var(--button-text-warning);
		.loading {
			@include mixins.loading-animation($size: 10px, $color: dark);
		}
	}
	&.info {
		background-color: var(--button-bg-info);
		border-color: var(--button-bg-info);
		color: var(--button-text-info);
		.loading {
			@include mixins.loading-animation($size: 10px, $color: light);
		}
	}
	&.light {
		background-color: var(--button-bg-light);
		border-color: var(--button-bg-light);
		color: var(--button-text-light);
		.loading {
			@include mixins.loading-animation($size: 10px, $color: dark);
		}
	}
	&.dark {
		background-color: var(--button-bg-dark);
		border-color: var(--button-bg-dark);
		color: var(--button-text-dark);
		.loading {
			@include mixins.loading-animation($size: 10px, $color: light);
		}
	}
	&:hover {
		&.default {
			background-color: var(--neutral-700);
			border-color: var(--neutral-700);
			color: var(--font-color-light);
		}
		&.primary {
			background-color: var(--button-hover-bg-primary);
			border-color: var(--button-hover-bg-primary);
			color: var(--button-hover-text-primary);
		}
		&.danger {
			background-color: var(--button-hover-bg-danger);
			border-color: var(--button-hover-bg-danger);
			color: var(--button-hover-text-danger);
		}
		&.success {
			background-color: var(--button-hover-bg-success);
			border-color: var(--button-hover-bg-success);
			color: var(--button-hover-text-success);
		}
		&.warning {
			background-color: var(--button-hover-bg-warning);
			border-color: var(--button-hover-bg-warning);
			color: var(--button-hover-text-warning);
		}
		&.info {
			background-color: var(--button-hover-bg-info);
			border-color: var(--button-hover-bg-info);
			color: var(--button-hover-text-info);
		}
		&.light {
			background-color: var(--button-hover-bg-light);
			border-color: var(--button-hover-bg-light);
			color: var(--button-hover-text-light);
		}
		&.dark {
			background-color: var(--button-hover-bg-dark);
			border-color: var(--button-hover-bg-dark);
			color: var(--button-hover-text-dark);
		}
	}

	&.large {
		font-size: var(--button-font-size-lg);
		padding: 15px 30px;
	}
	&.medium {
		font-size: var(--button-font-size-md);
		padding: 10px 20px;
	}
	&.small {
		font-size: var(--button-font-size-md);
		padding: 5px 10px;
	}
}
</style>
