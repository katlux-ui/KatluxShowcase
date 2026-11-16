<template lang="pug">
.KMaskTextbox
	label.k-input-label(v-if="label") {{ label }}
	KTextbox(
		:modelValue="maskedValue"
		:placeholder="placeholder"
		:showClear="showClear"
		:clear="handleClear"
		:maxlength="mask.length"
		:validation="validation"
		:validationText="validationText"
		@update:modelValue="handleUpdate"
	)
</template>

<script lang="ts" setup>
defineProps<{
	label?: string
	maskedValue: string
	placeholder: string
	showClear: boolean
	mask: string
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
}>()

const emit = defineEmits<{
	(e: 'update:maskedValue', value: string): void
	(e: 'clear'): void
}>()

const handleUpdate = (value: string) => {
	emit('update:maskedValue', value)
}

const handleClear = () => {
	emit('clear')
}
</script>

<style lang="scss" scoped>
// No additional styles needed - KTextbox handles everything
</style>
