<template lang="pug">
	.UIMaskTextbox
		UITextbox(v-model="text" :placeholder="placeholder" showClear)
</template>
<script lang="ts" setup>
	const props = defineProps<{
		modelValue?: string
		placeholder?: string
		showClear?: boolean
		mask: string
	}>()

	const emit = defineEmits<{
		(e: 'update:modelValue', value: string): void
	}>()

	const text = computed({
		get: () => props.modelValue,
		set: (value) => emit('update:modelValue', value),
	})
</script>
<style lang="scss"></style>
