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
import type { KMaskTextboxProps, KMaskTextboxEmits } from '@katlux/preset-modern/types'

defineProps<KMaskTextboxProps>()

const emit = defineEmits<KMaskTextboxEmits>()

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
