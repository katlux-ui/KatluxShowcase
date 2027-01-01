<template lang="pug">
KBaseLink.KButton(v-if="isLink" :href="href" @click="onClick" :class="buttonClasses")
	span.button-icon(v-if="$slots.icon")
		slot(name="icon")
	span.button-text(v-if="$slots.default")
		slot
	span.loading(v-if="loading")
button.KButton(v-else @click="onClick" :class="buttonClasses" :disabled="isDisabled")
	span.button-icon(v-if="$slots.icon")
		slot(name="icon")
	span.button-text(v-if="$slots.default")
		slot
	span.loading(v-if="loading")
</template>

<script lang="ts" setup>
// Default template for KButton
defineProps<{
	isLink: boolean
	isDisabled: boolean
	buttonClasses: string | Record<string, boolean | undefined> | Array<string | Record<string, boolean | undefined>>
	onClick: (e?: MouseEvent) => void
	href?: string
	loading?: boolean
	iconOnly?: boolean
}>()
</script>

<style lang="scss" scoped>
@use "../../assets/scss/mixins.scss" as mixins;
.KButton {
	--current-button-border-color: var(--button-bg-default);
	border-radius: var(--button-border-radius);
	font-family: var(--button-font-family, var(--font-family));
	font-weight: 400;
	cursor: pointer;
	transition: all var(--transition-normal, 0.3s ease);
	border-style: var(--button-border-style, solid);
	border-width: var(--button-border-width, 1px);
	border-color: var(--button-border-color, var(--current-button-border-color));
	box-shadow: var(--button-shadow, none);
	display: inline-flex;
	gap: 10px;
	align-items: center;
	text-decoration: none;

	&:focus-visible {
		outline: var(--button-focus-outline, none);
		outline-offset: var(--button-focus-outline-offset, 0);
	}

	&:active {
		border-color: var(--button-active-border-color, var(--button-border-color, var(--current-button-border-color)));
		box-shadow: var(--button-active-shadow, var(--button-shadow, none));
		transform: var(--button-active-transform, none);
	}

	&:disabled {
		opacity: 0.5;
		cursor: not-allowed;
		pointer-events: none;
	}

	&.default {
		--current-button-border-color: var(--button-bg-default);
		background: var(--button-bg-default);
		color: var(--button-text-default);
		.loading {
			@include mixins.loading-animation($size: 10px, $color: light);
		}
	}
	&.primary {
		--current-button-border-color: var(--button-bg-primary);
		background: var(--button-bg-primary);
		color: var(--button-text-primary);
		.loading {
			@include mixins.loading-animation($size: 10px, $color: light);
		}
	}
	&.danger {
		--current-button-border-color: var(--button-bg-danger);
		background: var(--button-bg-danger);
		color: var(--button-text-danger);
		.loading {
			@include mixins.loading-animation($size: 10px, $color: light);
		}
	}
	&.success {
		--current-button-border-color: var(--button-bg-success);
		background: var(--button-bg-success);
		color: var(--button-text-success);
		.loading {
			@include mixins.loading-animation($size: 10px, $color: light);
		}
	}
	&.warning {
		--current-button-border-color: var(--button-bg-warning);
		background: var(--button-bg-warning);
		color: var(--button-text-warning);
		.loading {
			@include mixins.loading-animation($size: 10px, $color: dark);
		}
	}
	&.info {
		--current-button-border-color: var(--button-bg-info);
		background: var(--button-bg-info);
		color: var(--button-text-info);
		.loading {
			@include mixins.loading-animation($size: 10px, $color: light);
		}
	}
	&.light {
		--current-button-border-color: var(--button-bg-light);
		background: var(--button-bg-light);
		color: var(--button-text-light);
		.loading {
			@include mixins.loading-animation($size: 10px, $color: dark);
		}
	}
	&.dark {
		--current-button-border-color: var(--button-bg-dark);
		background: var(--button-bg-dark);
		color: var(--button-text-dark);
		.loading {
			@include mixins.loading-animation($size: 10px, $color: light);
		}
	}
	&:hover {
		&.default {
			--current-button-border-color: var(--button-hover-bg-default);
			background: var(--button-hover-bg-default);
			color: var(--button-hover-text-default);
		}
		&.primary {
			--current-button-border-color: var(--button-hover-bg-primary);
			background: var(--button-hover-bg-primary);
			color: var(--button-hover-text-primary);
		}
		&.danger {
			--current-button-border-color: var(--button-hover-bg-danger);
			background: var(--button-hover-bg-danger);
			color: var(--button-hover-text-danger);
		}
		&.success {
			--current-button-border-color: var(--button-hover-bg-success);
			background: var(--button-hover-bg-success);
			color: var(--button-hover-text-success);
		}
		&.warning {
			--current-button-border-color: var(--button-hover-bg-warning);
			background: var(--button-hover-bg-warning);
			color: var(--button-hover-text-warning);
		}
		&.info {
			--current-button-border-color: var(--button-hover-bg-info);
			background: var(--button-hover-bg-info);
			color: var(--button-hover-text-info);
		}
		&.light {
			--current-button-border-color: var(--button-hover-bg-light);
			background: var(--button-hover-bg-light);
			color: var(--button-hover-text-light);
		}
		&.dark {
			--current-button-border-color: var(--button-hover-bg-dark);
			background: var(--button-hover-bg-dark);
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

	&.icon-only {
		padding: 0;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		aspect-ratio: 1 / 1;

		&.large {
			width: 44px;
			height: 44px;
		}

		&.medium {
			width: 36px;
			height: 36px;
		}

		&.small {
			width: 28px;
			height: 28px;
		}
	}
}
</style>
