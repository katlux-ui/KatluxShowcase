<template lang="pug">
.showcase-viewer
	h2(v-if="title").showcase-title {{ title }}
	KTabs
		KTabItem(title="Showcase" :isOpen="true")
			.showcase-content
				slot(name="showcase")
		KTabItem(title="Code Usage")
			.code-content
				slot(name="code")
</template>

<script setup lang="ts">
defineProps<{
	title?: string
}>()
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
