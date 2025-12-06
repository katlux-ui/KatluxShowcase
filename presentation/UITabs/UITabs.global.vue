<template lang="pug">
	.UITab
		UIPanel
			template(#header)
				UIGrid(direction="row")
					UIButton(v-for="(item, index) of items" @click="toggleItem(index)" size="small" :disabled="isOpen(index)") {{item.title}}
			slot
</template>
<script lang="ts" setup>
	import { ref, provide, useSlots, computed, Fragment, isVNode, type VNode, watch } from 'vue'

	// Track open indexes (array for multi, single value for single)
	const openIndexes = ref<number[]>([])
	const slots = useSlots()

	const items = computed(() => {
		if (!slots.default) return []
		const vnodes = slots.default()
		const tabs: any[] = []

		const processVNode = (vnode: VNode) => {
			if (vnode.type === Fragment && Array.isArray(vnode.children)) {
				vnode.children.forEach((child) => {
					if (isVNode(child)) processVNode(child)
				})
			} else if (vnode.props && 'title' in vnode.props) {
				tabs.push({ title: vnode.props.title, ...vnode.props })
			}
		}

		vnodes.forEach(processVNode)
		return tabs
	})

	watch(items, (newItems) => {
		if (openIndexes.value.length === 0) {
			newItems.forEach((item, index) => {
				if (item.isOpen === true || item.isOpen === 'true' || item.isOpen === '') {
					openIndexes.value.push(index)
				}
			})
		}
	}, { immediate: true })

	let registerCount = 0
	function registerItem(item: any) {
		return registerCount++
	}
	function toggleItem(index: number) {
		openIndexes.value = [index]
	}
	function isOpen(index: number) {
		return openIndexes.value.includes(index)
	}

	provide('tabRegister', registerItem)
	provide('tabToggle', toggleItem)
	provide('tabIsOpen', isOpen)
</script>
<style lang="scss"></style>
