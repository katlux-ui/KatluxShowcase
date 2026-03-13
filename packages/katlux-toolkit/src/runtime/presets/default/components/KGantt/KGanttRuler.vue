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

const props = defineProps<{
	startMs: number
	endMs: number
}>()

interface IGanttMarker {
	label: string
	position: number
}

const markers = computed((): IGanttMarker[] => {
	const { startMs, endMs } = props
	const duration = endMs - startMs
	if (duration <= 0) return []

	const result: IGanttMarker[] = []
	const durationDays = duration / (1000 * 60 * 60 * 24)
	const d = new Date(startMs)
	d.setHours(0, 0, 0, 0)
	
	let stepUnit: 'day' | 'week' | 'month' = 'month'
	if (durationDays <= 31) {
		stepUnit = 'day'
	} else if (durationDays <= 180) {
		stepUnit = 'week'
		d.setDate(d.getDate() - d.getDay()) // Start of week (Sunday)
	} else {
		stepUnit = 'month'
		d.setDate(1)
	}

	while (d.getTime() < endMs) {
		const pct = ((d.getTime() - startMs) / duration) * 100
		if (pct <= 100) {
			let label = ''
			if (stepUnit === 'day') {
				label = d.toLocaleDateString('en', { month: 'short', day: 'numeric' })
			} else if (stepUnit === 'week') {
				label = d.toLocaleDateString('en', { month: 'short', day: 'numeric' })
			} else {
				label = d.toLocaleDateString('en', { month: 'short', year: '2-digit' })
			}

			result.push({
				label,
				position: Math.max(0, pct) // clamp to visible area
			})
		}
		
		if (stepUnit === 'day') {
			d.setDate(d.getDate() + 1)
		} else if (stepUnit === 'week') {
			d.setDate(d.getDate() + 7)
		} else {
			d.setMonth(d.getMonth() + 1)
		}
	}
	return result
})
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
