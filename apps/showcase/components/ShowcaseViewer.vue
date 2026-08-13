<template lang="pug">
.showcase-viewer
	h2(v-if="title").showcase-title {{ title }}
	KTabs(v-if="slots.code")
		KTabItem(title="Showcase" :isOpen="true")
			.showcase-content
				slot(name="showcase")
		KTabItem(title="Code Usage" v-if="slots.code")
			.code-content
				slot(name="code")
	slot(v-else name="showcase")
	
</template>

<script setup lang="ts">
import { useSlots } from 'vue'

defineProps<{
	title?: string
}>()

const slots = useSlots()
</script>

<style lang="scss" scoped>
.showcase-viewer {
	margin-bottom: 3rem;
	
	.showcase-title {
		margin-bottom: 1rem;
		font-size: 1.5rem;
		font-weight: 600;
		color: var(--font-color-heading);
	}
	
	.showcase-content {
		padding: 1rem;
	}
	
	.code-content {
		padding: 1rem;
	}
}
</style>
