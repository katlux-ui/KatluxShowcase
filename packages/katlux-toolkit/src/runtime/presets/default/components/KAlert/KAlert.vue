<template lang="pug">
Transition(name="k-alert-fade")
	.KAlert(v-if="visible" :class="[props.type]" role="alert")
		.alert-icon {{ icon }}
		.alert-body
			.alert-title(v-if="props.title") {{ props.title }}
			.alert-content
				slot
		button.alert-dismiss(v-if="props.dismissible" @click="dismiss" :aria-label="t('Dismiss')")
			| ×
</template>

<script lang="ts" setup>
import type { KAlertProps } from '../../../../components/KAlert/KAlert.logic'
import { useKAlertLogic } from '../../../../components/KAlert/KAlert.logic'

const props = defineProps<KAlertProps>()
const emit = defineEmits<{ dismiss: [] }>()
const { visible, dismiss, icon } = useKAlertLogic(props, () => emit('dismiss'))

const nuxtApp = useNuxtApp?.()
const t = (key: string) => nuxtApp?.$t ? nuxtApp.$t(key) : key
</script>

<style lang="scss" scoped>
.KAlert {
	display: flex;
	align-items: flex-start;
	gap: 0.75rem;
	padding: 0.875rem 1.125rem;
	border-radius: var(--border-radius-md, 8px);
	border: 1px solid transparent;
	font-size: var(--font-size-md, 14px);
	line-height: 1.5;
	margin-bottom: 0.75rem;

	// Type variants
	&.info {
		background-color: var(--info-color-light, #cffafe);
		border-color: var(--info-color, #06b6d4);
		color: var(--cyan-900, #164e63);
	}
	&.success {
		background-color: var(--success-color-light, #dcfce7);
		border-color: var(--success-color, #4caf50);
		color: var(--green-900, #14532d);
	}
	&.warning {
		background-color: var(--warning-color-light, #fef9c3);
		border-color: var(--warning-color, #eab308);
		color: var(--yellow-900, #713f12);
	}
	&.danger {
		background-color: var(--error-color-light, #fee2e2);
		border-color: var(--error-color, #ef4444);
		color: var(--red-900, #7f1d1d);
	}

	.alert-icon {
		font-size: 1.1rem;
		flex-shrink: 0;
		margin-top: 1px;
	}

	.alert-body {
		flex: 1;
		min-width: 0;
	}

	.alert-title {
		font-weight: var(--font-weight-semibold, 600);
		margin-bottom: 0.25rem;
	}

	.alert-content {
		font-size: var(--font-size-md, 14px);
	}

	.alert-dismiss {
		background: none;
		border: none;
		cursor: pointer;
		font-size: 1.25rem;
		line-height: 1;
		opacity: 0.6;
		color: inherit;
		padding: 0;
		flex-shrink: 0;
		transition: opacity var(--transition-fast, 0.15s ease);

		&:hover {
			opacity: 1;
		}
	}
}

.k-alert-fade-enter-active,
.k-alert-fade-leave-active {
	transition: all var(--transition-normal, 0.3s ease);
	overflow: hidden;
}
.k-alert-fade-enter-from,
.k-alert-fade-leave-to {
	opacity: 0;
	max-height: 0;
	padding-top: 0;
	padding-bottom: 0;
	margin-bottom: 0;
}
.k-alert-fade-enter-to,
.k-alert-fade-leave-from {
	opacity: 1;
	max-height: 200px;
}
</style>
