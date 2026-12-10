<template lang="pug">
.KLoader(:class="computedClasses" role="status" :aria-live="props.loading ? 'polite' : undefined")
	.KLoader__spinner
	.KLoader__label(v-if="props.label || $slots.default")
		slot {{ props.label }}
</template>

<script lang="ts" setup>
import { computed } from 'vue'
const props = defineProps<{
	loading: boolean
	overlay?: boolean
	size?: 'small' | 'medium' | 'large'
	label?: string
	loaderClasses?: Record<string, boolean> | Array<string | Record<string, boolean>>
}>()

const computedClasses = computed(() => {
	const base = {
		'is-loading': props.loading,
		'is-overlay': props.overlay,
		[`is-${props.size || 'medium'}`]: true,
	}
	if (!props.loaderClasses) return base
	if (Array.isArray(props.loaderClasses)) {
		return [base, ...props.loaderClasses]
	}
	return { ...base, ...props.loaderClasses }
})
</script>

<style lang="scss" scoped>
.KLoader {
	display: none;
	
	&.is-loading {
		display: flex;
		flex-direction: column;
		justify-content: center;
		align-items: center;
		gap: var(--gap-sm);
	}

	&__label {
		font-size: var(--font-size-sm);
		font-weight: var(--font-weight-medium);
		color: var(--font-color-primary);
		text-align: center;
	}

	&.is-overlay {
		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		height: 100%;
		background-color: var(--component-overlay-bg);
		z-index: 10;
	}

	&__spinner {
		border: 3px solid var(--border-color-light);
		border-top-color: var(--primary-500);
		border-radius: 50%;
		animation: spin 0.8s linear infinite;
	}

	&.is-small .KLoader__spinner {
		width: var(--gap-md);
		height: var(--gap-md);
		border-width: 2px;
	}

	&.is-medium .KLoader__spinner {
		width: var(--gap-lg);
		height: var(--gap-lg);
		border-width: 3px;
	}

	&.is-large .KLoader__spinner {
		width: var(--gap-xl);
		height: var(--gap-xl);
		border-width: 4px;
	}
}

@keyframes spin {
	to {
		transform: rotate(360deg);
	}
}
</style>
