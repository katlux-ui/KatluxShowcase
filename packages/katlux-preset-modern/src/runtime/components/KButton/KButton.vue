<template lang="pug">
NuxtLink.KButton.modern-button(v-if="isLink" :to="href" @click="onClick" :class="buttonClasses")
	.button-content
		.button-icon(v-if="$slots.icon")
			slot(name="icon")
		.button-text
			slot
		.button-loader(v-if="loading")
			.spinner
button.KButton.modern-button(v-else @click="onClick" :class="buttonClasses" :disabled="isDisabled")
	.button-content
		.button-icon(v-if="$slots.icon")
			slot(name="icon")
		.button-text
			slot
		.button-loader(v-if="loading")
			.spinner
</template>

<script lang="ts" setup>
type TButtonClassItem = string | Record<string, boolean | undefined>

// Modern template for KButton
defineProps<{
	isLink: boolean
	isDisabled: boolean
	buttonClasses: TButtonClassItem | TButtonClassItem[]
	onClick: (e?: MouseEvent) => void
	href?: string
	loading?: boolean
}>()
</script>

<style lang="scss" scoped>
.KButton.modern-button {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	vertical-align: middle;
	box-sizing: border-box;
	border-radius: var(--button-border-radius);
	font-weight: var(--font-weight-semibold);
	cursor: pointer;
	transition: all var(--transition-bounce);
	border: 2px solid transparent;
	position: relative;
	overflow: hidden;
	text-decoration: none;
	box-shadow: var(--shadow-md);

	&:hover, &:focus, &:active {
		text-decoration: none;
	}

	&:visited {
		color: inherit;
	}

	.button-content {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--gap-sm);
		position: relative;
		z-index: 1;
		width: 100%;
		height: 100%;
	}

	.button-icon {
		display: flex;
		align-items: center;
		font-size: 1.2em;
	}

	.button-text {
		display: flex;
		align-items: center;
	}

	.button-loader {
		position: absolute;
		right: 12px;
		top: 50%;
		transform: translateY(-50%);

		.spinner {
			width: 16px;
			height: 16px;
			border: 2px solid rgba(255, 255, 255, 0.3);
			border-top-color: white;
			border-radius: 50%;
			animation: spin 0.6s linear infinite;
		}
	}

	&::before {
		content: '';
		position: absolute;
		top: 0;
		left: 0;
		right: 0;
		bottom: 0;
		background: linear-gradient(135deg, rgba(255, 255, 255, 0.1) 0%, rgba(255, 255, 255, 0) 100%);
		opacity: 0;
		transition: opacity var(--transition-normal);
	}

	&:hover::before {
		opacity: 1;
	}

	&:disabled {
		opacity: 0.6;
		cursor: not-allowed;
		pointer-events: none;
		box-shadow: none;
	}

	// Color variants
	&.default, &.primary {
		background: var(--button-bg-primary);
		color: var(--button-text-primary);

		&:hover {
			transform: translateY(-2px);
			box-shadow: var(--shadow-glow-primary, var(--shadow-lg));
		}
	}

	&.danger {
		background: var(--button-bg-danger);
		color: var(--button-text-danger);

		&:hover {
			transform: translateY(-2px);
			box-shadow: var(--shadow-glow-danger, var(--shadow-lg));
		}
	}

	&.success {
		background: var(--button-bg-success);
		color: var(--button-text-success);

		&:hover {
			transform: translateY(-2px);
			box-shadow: var(--shadow-glow-success, var(--shadow-lg));
		}
	}

	&.warning {
		background: var(--button-bg-warning);
		color: var(--button-text-warning);

		&:hover {
			transform: translateY(-2px);
			box-shadow: var(--shadow-lg);
		}

		.spinner {
			border-color: rgba(51, 51, 51, 0.3);
			border-top-color: #333;
		}
	}

	&.info {
		background: var(--button-bg-info);
		color: var(--button-text-info);

		&:hover {
			transform: translateY(-2px);
			box-shadow: var(--shadow-lg);
		}
	}

	&.light {
		background: var(--button-bg-light);
		color: var(--button-text-light);
		border-color: var(--border-color-medium);

		&:hover {
			transform: translateY(-2px);
			box-shadow: var(--shadow-lg);
		}

		.spinner {
			border-color: rgba(51, 51, 51, 0.3);
			border-top-color: #333;
		}
	}

	&.dark {
		background: var(--button-bg-dark);
		color: var(--button-text-dark);

		&:hover {
			transform: translateY(-2px);
			box-shadow: var(--shadow-lg);
		}
	}

	// Size variants
	&.large {
		font-size: var(--font-size-lg);
		padding: var(--gap-md) var(--gap-xl);
		border-radius: var(--border-radius-lg);

		.button-icon {
			font-size: 1.3em;
		}
	}

	&.medium {
		font-size: var(--font-size-md);
		padding: var(--gap-sm) var(--gap-lg);
		border-radius: var(--button-border-radius);
	}

	&.small {
		font-size: var(--font-size-sm);
		padding: var(--gap-sm) var(--gap-md);
		border-radius: var(--border-radius-sm);

		.button-icon {
			font-size: 1.1em;
		}

		.spinner {
			width: 12px;
			height: 12px;
		}
	}

	&.icon-only {
		padding: 0;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		aspect-ratio: 1 / 1;

		.button-text {
			display: none;
		}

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

	&:active {
		transform: translateY(0);
	}
}

@keyframes spin {
	to {
		transform: rotate(360deg);
	}
}
</style>
