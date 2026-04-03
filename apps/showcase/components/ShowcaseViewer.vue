<template lang="pug">
.showcase-viewer
	KTabs
		KTabItem(title="Showcase" :isOpen="true")
			.showcase-content
				slot(name="showcase")
		KTabItem(title="Code Usage")
			.code-content
				slot(name="code")
</template>

<script setup lang="ts">
</script>

<style lang="scss" scoped>
.showcase-viewer {
	margin-bottom: 2rem;
	
	.showcase-content {
		padding: 1rem;
	}
	
	.code-content {
		padding: 1rem;
	}
}
</style>
