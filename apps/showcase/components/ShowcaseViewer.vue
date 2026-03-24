<template lang="pug">
.showcase-viewer
	KTabs
		KTabItem(title="Showcase" :isOpen="true")
			.showcase-content
				slot(name="showcase")
		KTabItem(title="Code Usage")
			.code-content
				slot(name="code")
		KTabItem(title="API")
			.api-content
				slot(name="api")
</template>

<script setup lang="ts">
</script>

<style lang="scss">
.api-table {
	width: 100%;
	border-collapse: collapse;
	th, td {
		padding: 0.75rem;
		border-bottom: 1px solid var(--k-color-gray-200, #eee);
		text-align: left;
	}
	th {
		font-weight: bold;
		background-color: var(--k-color-gray-100, #f5f5f5);
	}
}

.api-description {
	margin-bottom: 1rem;
	color: var(--k-color-gray-600);
}
</style>

<style lang="scss" scoped>
.showcase-viewer {
	margin-bottom: 2rem;
	
	.showcase-content, .api-content {
		padding: 1rem;
	}
	
	.code-content {
		padding: 1rem;
		background-color: var(--k-color-gray-900, #1e1e1e);
		color: var(--k-color-gray-100, #f8f8f2);
		border-radius: 4px;
		overflow-x: auto;
		
		pre {
			margin: 0;
			font-family: monospace;
			font-size: 0.9rem;
		}
	}
}
</style>
