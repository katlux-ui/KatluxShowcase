<template lang="pug">
	.accordion
		UIGrid(direction="column" :gap="'md'" align="stretch")
			slot
</template>
<script lang="ts" setup>
	import { ref, provide } from 'vue'
	const props = defineProps<{
		multiOpen?: boolean
	}>()
	// Track open indexes (array for multi, single value for single)
	const openIndexes = ref<number[]>([])
	const items = ref<any[]>([])
	function registerItem(item: any) {
		items.value.push(item)
		return items.value.length - 1 // index
	}
	function toggleItem(index: number) {
		if (props.multiOpen) {
			if (openIndexes.value.includes(index)) {
				openIndexes.value = openIndexes.value.filter((i) => i !== index)
			} else {
				openIndexes.value.push(index)
			}
		} else {
			if (openIndexes.value[0] === index) {
				openIndexes.value = []
			} else {
				openIndexes.value = [index]
			}
		}
	}
	function isOpen(index: number) {
		return openIndexes.value.includes(index)
	}
	provide('accordionRegister', registerItem)
	provide('accordionToggle', toggleItem)
	provide('accordionIsOpen', isOpen)
</script>
<style lang="scss"></style>
