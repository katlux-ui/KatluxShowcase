<template lang="pug">
.KTextbox-wrapper(:class="$attrs.class" :style="$attrs.style")
	label.k-input-label(v-if="label") {{ label }}
	.KTextbox.modern-textbox(:class="validation ? `is-${validation}` : ''")
		input(v-bind="inputAttrs" :type="props.type" v-model="text" :placeholder="placeholder")
		.clear-button(v-if="showClear" @click.stop="clear" @mousedown.stop role="button" :aria-label="t('Clear input')")
			KIcon(iconname="close" width="16" height="16")
	span.validation-text(v-if="validation && ['success', 'warning', 'error'].includes(validation) && validationText" :class="`is-${validation}`") {{ validationText }}
</template>

<script lang="ts" setup>
import { computed, useAttrs } from 'vue'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'

const { t } = useKatluxI18n()

defineOptions({
	inheritAttrs: false
})

// Modern template for KTextbox
const props = defineProps<{
	label?: string
	text: string
	showClear: boolean
	clear: () => void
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
	set: (value) => emit('update:text', value)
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
	
	.clear-button {
		position: absolute;
		right: var(--component-gap);
		top: 50%;
		transform: translateY(-50%);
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
			transform: translateY(-50%) scale(0.95);
		}
	}
}
</style>
