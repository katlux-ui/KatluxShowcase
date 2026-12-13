<template lang="pug">
.KTextbox-wrapper(:class="$attrs.class" :style="$attrs.style")
	label.k-input-label(v-if="label") {{ label }}
	.KTextbox.modern-textbox(:class="[validation ? `is-${validation}` : '', { 'is-loading': loading }]")
		input(ref="inputRef" v-bind="inputAttrs" :type="props.type" v-model="text" :placeholder="placeholder" :aria-busy="loading ? 'true' : undefined")
		.KTextbox__actions(v-if="loading || showClear")
			KLoader.KTextbox__loader(v-if="loading" :loading="loading" size="small")
			.clear-button(v-if="showClear" @click.stop="clear" @mousedown.stop role="button" :aria-label="t('Clear input')")
				KIcon(iconname="close" width="16" height="16")
	span.validation-text(v-if="validation && ['success', 'warning', 'error'].includes(validation) && validationText" :class="`is-${validation}`") {{ validationText }}
</template>

<script lang="ts" setup>
import { computed, ref, useAttrs } from 'vue'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'

const { t } = useKatluxI18n()
const inputRef = ref<{ focus?: () => void } | null>(null)

defineExpose({
	focus: () => inputRef.value?.focus?.()
})

defineOptions({
	inheritAttrs: false
})

// Modern template for KTextbox
const props = defineProps<{
	label?: string
	text: string | number
	showClear: boolean
	clear: () => void
	loading?: boolean
	placeholder: string
	type: string
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
}>()

const emit = defineEmits<{
	(e: 'update:text', value: string): void
}>()

const text = computed({
	get: () => props.text,
	set: (value) => emit('update:text', String(value ?? ''))
})

const attrs = useAttrs()
const inputAttrs = computed(() => {
	const { class: _, style: __, ...rest } = attrs
	return rest
})
</script>

<style lang="scss" scoped>
.KTextbox-wrapper {
	display: flex;
	flex-direction: column;
	flex: 1;
	min-width: var(--input-min-width, 140px);
}

.KTextbox.modern-textbox {
	position: relative;
	display: flex;
	align-items: center;
	border: var(--input-border);
	border-radius: var(--border-radius-sm);
	background: var(--input-bg);
	height: var(--input-height);
	box-sizing: border-box;
	transition: all var(--transition-bounce);
	box-shadow: var(--shadow-sm);

	&:focus-within {
		border-color: var(--input-focus-border-color);
		box-shadow: var(--input-focus-shadow), var(--shadow-sm);
	}

	&:hover {
		border-color: var(--input-hover-border-color);
	}
	
	input {
		flex: 1;
		min-width: 0;
		background: transparent;
		border: none;
		outline: none;
		font-size: 15px;
		color: var(--font-color-primary);
		box-sizing: border-box;
		padding: 0 var(--component-gap);
		height: 100%;
		width: 100%;

		&::placeholder {
			color: var(--neutral-400);
		}
	}
	
	.KTextbox__actions {
		display: flex;
		align-items: center;
		gap: var(--gap-sm);
		padding-right: var(--component-gap);
		flex-shrink: 0;
	}

	.KTextbox__loader {
		flex-shrink: 0;
	}

	.clear-button {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 24px;
		height: 24px;
		color: var(--neutral-500);
		cursor: pointer;
		transition: all var(--transition-fast);

		&:hover {
			color: var(--neutral-700);
		}

		&:active {
			transform: scale(0.95);
		}
	}
}
</style>
