<template lang="pug">
.KTextarea-wrapper(:class="$attrs.class" :style="$attrs.style")
	label.k-input-label(v-if="label") {{ label }}
	textarea.KTextarea(v-bind="textareaAttrs" v-model="text" :placeholder="placeholder" :rows="rows" :class="validation ? `is-${validation}` : ''")
	span.validation-text(v-if="validation && ['success', 'warning', 'error'].includes(validation) && validationText" :class="`is-${validation}`") {{ validationText }}
</template>

<script lang="ts" setup>
import { useAttrs, computed } from 'vue'

defineOptions({
	inheritAttrs: false
})

// Default template for KTextarea
const text = defineModel<string>('text')

const props = defineProps<{
	label?: string
	placeholder: string
	rows: number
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
.KTextarea {
	border: var(--input-border);
	border-radius: var(--input-border-radius);
	background-color: var(--input-bg);
	padding: var(--component-gap);
	font-family: inherit;
	font-size: 14px;
	resize: vertical;
	outline: none;
	width: 100%;
	box-sizing: border-box;

	&:focus {
		border-color: var(--input-focus-border-color);
	}
}
</style>
