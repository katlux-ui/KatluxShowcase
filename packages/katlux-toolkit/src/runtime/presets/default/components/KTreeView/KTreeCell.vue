<template lang="pug">
.tree-cell(:style="{ '--tree-node-depth': depth, '--tree-depth': depth }")
	.tree-toggle(
		v-if="hasChildren"
		role="button"
		tabindex="0"
		:aria-expanded="isExpanded"
		aria-label="Toggle node"
		@click.stop="toggle"
		@keydown.enter.prevent.stop="toggle"
		@keydown.space.prevent.stop="toggle"
	)
		KIcon(iconname="chevron" :width="12" :height="12" :rotate="isExpanded ? '90' : '0'")
	.tree-spacer(v-else)
	span.tree-content {{ value }}
</template>

<script lang="ts" setup>
defineProps<{
	value: unknown
	depth: number
	hasChildren: boolean
	isExpanded: boolean
	toggle: () => void
}>()
</script>

<style lang="scss" scoped>
.tree-cell {
	display: flex;
	align-items: center;
	gap: 4px;
	padding-left: calc(var(--tree-node-depth, var(--tree-depth, 0)) * var(--tree-indent, 24px));
}

.tree-toggle {
	cursor: pointer;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 20px;
	height: 20px;
	border-radius: 2px;
	flex-shrink: 0;

	&:hover {
		background-color: var(--hover-light, #e0e0e0);
	}
}

.tree-spacer {
	width: 20px;
	flex-shrink: 0;
	display: inline-block;
}

.tree-content {
	flex: 1;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
</style>
