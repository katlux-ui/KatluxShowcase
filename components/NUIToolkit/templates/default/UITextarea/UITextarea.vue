<template lang="pug">
textarea.UITextarea(v-model="internalText" :placeholder="placeholder" :rows="rows")
</template>

<script lang="ts" setup>
import { computed } from 'vue'
// Default template for UITextarea
const props = defineProps<{
	text: string
	placeholder: string
	rows: number
}>()

const emit = defineEmits<{
	(e: 'update:text', value: string): void
}>()

const internalText = computed({
	get: () => props.text,
	set: (value) => emit('update:text', value)
})
</script>

<style lang="scss" scoped>
.UITextarea {
	border: $input-border;
	border-radius: $input-border-radius;
	background-color: $neutral-50;
	padding: $component-gap;
	font-family: inherit;
	font-size: 14px;
	resize: vertical;
	outline: none;
	width: 100%;
	box-sizing: border-box;

	&:focus {
		border-color: darken($neutral-900, 10%);
	}
}
</style>
