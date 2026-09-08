<template lang="pug">
.KTextarea-wrapper(:class="$attrs.class" :style="$attrs.style")
	label.k-input-label(v-if="label") {{ label }}
	textarea.KTextarea.modern-textarea(
		v-bind="textareaAttrs"
		v-model="text"
		:placeholder="placeholder"
		:rows="rows"
		:class="validation ? `is-${validation}` : ''"
	)
	span.validation-text(v-if="validation && ['success', 'warning', 'error'].includes(validation) && validationText" :class="`is-${validation}`") {{ validationText }}
</template>

<script lang="ts" setup>
import { useAttrs, computed } from 'vue'

defineOptions({
	inheritAttrs: false
})

// Modern template for KTextarea
const text = defineModel<string>('text')

const props = defineProps<{
	placeholder: string
	rows: number
	label?: string
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
}>()

const attrs = useAttrs()
const textareaAttrs = computed(() => {
	const { class: _, style: __, ...rest } = attrs
	return rest
})
</script>

<style lang="scss" scoped>
.KTextarea-wrapper {
	display: flex;
	flex-direction: column;
	width: 100%;
}

.KTextarea.modern-textarea {
	border: 2px solid var(--border-color-medium);
	border-radius: var(--border-radius-sm);
	background: var(--input-bg);
	padding: var(--gap-sm) var(--gap-md);
	font-family: var(--font-family);
	font-size: var(--font-size-md);
	color: var(--font-color-primary);
	resize: vertical;
	outline: none;
	width: 100%;
	box-sizing: border-box;
	transition: all var(--transition-bounce);
	box-shadow: var(--shadow-sm);
	line-height: 1.5;

	&::placeholder {
		color: var(--neutral-400);
	}

	&:hover {
		border-color: var(--neutral-400);
	}

	&:focus {
		border-color: var(--primary-500);
		box-shadow: var(--input-focus-shadow), var(--shadow-sm);
	}

	&:disabled {
		background-color: var(--neutral-100);
		border-color: var(--neutral-200);
		color: var(--neutral-400);
		cursor: not-allowed;
	}

	&.is-error {
		border-color: var(--color-danger, #ef4444);
		&:focus {
			box-shadow: 0 0 0 3px rgba(239, 68, 68, 0.2);
		}
	}

	&.is-warning {
		border-color: var(--color-warning, #f59e0b);
		&:focus {
			box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.2);
		}
	}

	&.is-success {
		border-color: var(--color-success, #10b981);
		&:focus {
			box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.2);
		}
	}
}

.validation-text {
	font-size: var(--font-size-xs, 12px);
	margin-top: 4px;

	&.is-error {
		color: var(--color-danger, #ef4444);
	}
	&.is-warning {
		color: var(--color-warning, #f59e0b);
	}
	&.is-success {
		color: var(--color-success, #10b981);
	}
}
</style>
