<template lang="pug">
.gantt-ruler
	.gantt-ruler__marker(
		v-for="marker in markers"
		:key="marker.label"
		:style="{ left: marker.position + '%' }"
	)
		.gantt-ruler__label {{ marker.label }}
		.gantt-ruler__line
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import { getGanttMarkers } from '#toolkit/components/KGantt/KGantt.logic'

const props = defineProps<{
	startMs: number
	endMs: number
	mode?: 'date' | 'numeric'
}>()

const markers = computed(() => getGanttMarkers(props.startMs, props.endMs, props.mode))
</script>

<style lang="scss" scoped>
.gantt-ruler {
	position: relative;
	width: 100%;
	height: 32px;
	overflow: hidden;

	&__marker {
		position: absolute;
		top: 0;
		bottom: 0;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
	}

	&__label {
		font-size: 0.68rem;
		font-weight: 600;
		color: var(--text-color-secondary, #64748b);
		padding: 4px 4px 0;
		white-space: nowrap;
		line-height: 1;
	}

	&__line {
		flex: 1;
		width: 1px;
		background: var(--border-color, #cbd5e1);
	}
}
</style>
