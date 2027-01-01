<template lang="pug">
.KTextbox-wrapper(:class="$attrs.class" :style="$attrs.style")
	label.k-input-label(v-if="label" :for="inputId") {{ label }}
	.KTextbox(:class="[validation ? `is-${validation}` : '', { 'is-loading': loading }]")
		input(ref="inputRef" :id="inputId" v-bind="inputAttrs" :type="props.type" v-model="text" :placeholder="placeholder" :aria-busy="loading ? 'true' : undefined")
		.KTextbox__actions(v-if="loading || showClear")
			KLoader.KTextbox__loader(v-if="loading" :loading="loading" size="small")
			KIcon(v-if="showClear" @click.stop="clear" @mousedown.stop iconname="close" width="10" height="10" role="button" :aria-label="t('Clear input')").closeIcon
	span.validation-text(v-if="validation && ['success', 'warning', 'error'].includes(validation) && validationText" :class="`is-${validation}`") {{ validationText }}
</template>

<script lang="ts" setup>
import { computed, ref, useAttrs, useId } from 'vue'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'

const { t } = useKatluxI18n()
const generatedId = useId()
const inputRef = ref<{ focus?: () => void } | null>(null)

defineExpose({
	focus: () => inputRef.value?.focus?.()
})

defineOptions({
	inheritAttrs: false
})

// Default template for KTextbox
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
const inputId = computed(() => (attrs.id as string) || generatedId)
const inputAttrs = computed(() => {
	const { class: _, style: __, id: ___, ...rest } = attrs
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

.KTextbox {
	position: relative;
	display: flex;
	align-items: center;
	border: var(--input-border);
	border-radius: var(--input-border-radius);
	box-shadow: var(--input-shadow, none);
	overflow: hidden;
	background-color: var(--input-bg);
	height: var(--input-height);
	box-sizing: border-box;
	transition: all var(--transition-fast, 0.2s ease);

	&:focus-within {
		border-color: var(--input-focus-border-color);
		box-shadow: var(--input-focus-shadow);
	}

	&:hover {
		border-color: var(--input-hover-border-color);
	}
	
	input {
		flex: 1;
		min-width: 0;
		background-color: var(--input-bg);
		color: var(--font-color-primary);
		box-sizing: border-box;
		padding: 0 var(--component-gap);
		border: none;
		outline: none;
		height: 100%;
		width: 100%;

		&::placeholder {
			color: var(--font-color-secondary);
			opacity: 0.7;
		}

		/* Hide arrows in Chrome, Safari, Edge, Opera */
		&::-webkit-outer-spin-button,
		&::-webkit-inner-spin-button {
			-webkit-appearance: none;
			margin: 0;
		}

		/* Hide arrows in Firefox */
		&[type=number] {
			-moz-appearance: textfield;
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

	.closeIcon {
		color: var(--icon-color-medium);
		cursor: pointer;
		flex-shrink: 0;
		min-width: 10px;
		
		&:hover {
			color: var(--icon-color-dark);
		}
	}
}
</style>
