<template lang="pug">
.UIMaskTextbox
	UITextbox(v-model="text" :placeholder="placeholder" :showClear="showClear")
</template>

<script lang="ts" setup>
import { computed } from 'vue'

const props = defineProps<{
	text: string
	placeholder: string
	showClear: boolean
	mask: string
}>()

const emit = defineEmits<{
	(e: 'update:text', value: string): void
}>()

const text = computed({
	get: () => props.text,
	set: (value) => emit('update:text', value)
})
</script>

<style lang="scss" scoped>
// Inherits styles or wraps them
</style>
