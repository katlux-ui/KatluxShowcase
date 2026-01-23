<template lang="pug">
.UIGrid(:class="classes")
	slot
</template>

<script lang="ts" setup>
const props = defineProps<{
	classes: string
}>()
</script>

<style lang="scss" scoped>
.UIGrid {
	display: flex;
	gap: var(--grid-gap);
	box-sizing: border-box;

	&.direction-row {
		flex-direction: row;
	}
	&.direction-column {
		flex-direction: column;
	}
	&.wrap {
		flex-wrap: wrap;
	}
	&.nowrap {
		flex-wrap: nowrap;
	}

	&.flex-child > * {
		flex-grow: 1;
		width: 100%; 
	}
	&.flex-align-start {
		align-items: flex-start;
	}
	&.flex-align-center {
		align-items: center;
	}
	&.flex-align-end {
		align-items: flex-end;
	}
	&.flex-align-baseline {
		align-items: baseline;
	}
	&.flex-align-stretch {
		align-items: stretch;
	}
	&.justify-start {
		justify-content: flex-start;
	}
	&.justify-center {
		justify-content: center;
	}
	&.justify-end {
		justify-content: flex-end;
	}
	&.justify-between {
		justify-content: space-between;
	}
	&.justify-around {
		justify-content: space-around;
	}
	&.justify-evenly {
		justify-content: space-evenly;
	}
	&.no-gap {
		gap: 0;
	}
}
</style>
