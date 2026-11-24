<template lang="pug">
Teleport(to="body" :disabled="!teleport")
	Transition(name="toast-fade")
		.KToast(
			v-if="modelValue"
			:class="[`type-${type}`, { 'is-fixed': teleport }]"
			:role="type === 'error' || type === 'danger' ? 'alert' : 'status'"
			@mouseenter="$emit('mouseenter', $event)"
			@mouseleave="$emit('mouseleave', $event)"
		)
			.KToast--content
				.KToast--title(v-if="title") {{ title }}
				.KToast--text
					slot {{ text }}
			.KToast--actions
				button.close-btn(@click="$emit('close')" aria-label="Close notification")
					KIcon(iconname="close" :width="16" :height="16")
</template>

<script lang="ts" setup>
import type { KToastType } from '#toolkit/components/KToast/KToast.logic'

defineProps<{
	modelValue: boolean
	text?: string
	title?: string
	timeout?: number
	teleport?: boolean
	type?: KToastType
	pauseOnHover?: boolean
}>()

defineEmits<{
	(e: 'update:modelValue', value: boolean): void
	(e: 'close'): void
	(e: 'mouseenter', event: MouseEvent): void
	(e: 'mouseleave', event: MouseEvent): void
}>()
</script>

<style lang="scss" scoped>
.KToast {
	--current-toast-bg: var(--panel-bg-default);
	--current-toast-border: var(--neutral-200);
	--current-toast-text: var(--font-color-default);

	display: flex;
	align-items: center;
	padding: var(--gap-sm) var(--gap-md);
	border-radius: var(--border-radius-md);
	border: 1px solid var(--current-toast-border);
	background-color: color-mix(in srgb, var(--current-toast-bg), transparent calc((1 - var(--panel-bg-opacity, 0.9)) * 100%));
	backdrop-filter: blur(var(--panel-blur, 8px));
	box-shadow: var(--shadow-lg);
	min-width: 250px;
	max-width: 450px;
	pointer-events: auto;
	z-index: 9999;

	&.is-fixed {
		position: fixed;
		top: 20px;
		right: 20px;
	}

	&.type-primary {
		--current-toast-bg: var(--panel-bg-primary);
		--current-toast-border: var(--color-primary-300);
	}
	&.type-success {
		--current-toast-bg: var(--panel-bg-success);
		--current-toast-border: var(--color-success-300);
	}
	&.type-warning {
		--current-toast-bg: var(--panel-bg-warning);
		--current-toast-border: var(--color-warning-300);
	}
	&.type-danger, &.type-error {
		--current-toast-bg: var(--panel-bg-danger);
		--current-toast-border: var(--color-danger-300);
	}
	&.type-info {
		--current-toast-bg: var(--panel-bg-info);
		--current-toast-border: var(--color-info-300);
	}

	&--content {
		flex: 1;
		color: var(--current-toast-text);
		margin-right: var(--gap-md);
		line-height: 1.4;
	}

	&--title {
		font-weight: 600;
		font-size: var(--font-size-md, 0.95rem);
		margin-bottom: 2px;
	}

	&--text {
		font-size: var(--font-size-sm, 0.875rem);
	}


	&--actions {
		display: flex;
		align-items: center;

		.close-btn {
			background: transparent;
			border: none;
			padding: 4px;
			cursor: pointer;
			display: flex;
			align-items: center;
			justify-content: center;
			border-radius: var(--border-radius-sm);
			color: var(--current-toast-text);
			opacity: 0.6;
			transition: opacity var(--transition-fast), background-color var(--transition-fast);

			&:hover {
				opacity: 1;
				background-color: rgba(0, 0, 0, 0.05);
			}
		}
	}
}

.toast-fade-enter-active,
.toast-fade-leave-active {
	transition: all 0.3s ease;
}

.toast-fade-enter-from,
.toast-fade-leave-to {
	opacity: 0;
	transform: translateY(-20px) scale(0.95);
}
</style>
