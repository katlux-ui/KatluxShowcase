<template lang="pug">
.KTab
	KPanel
		template(#header)
			KGrid(direction="row")
				KButton(v-for="(item, index) of items" @click="toggleItem(index)" size="small" :disabled="isOpen(index)") {{item.title}}
		slot
</template>

<script lang="ts" setup>
const props = defineProps<{
	items: any[]
	toggleItem: (index: number) => void
	isOpen: (index: number) => boolean
}>()
</script>

<style lang="scss" scoped>
</style>
