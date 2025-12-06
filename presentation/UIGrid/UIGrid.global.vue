<template lang="pug">
	.UIGrid(:class="classes")
		slot
</template>
<script lang="ts" setup>
	const props = defineProps({
		direction: {
			type: String as PropType<'row' | 'column'>,
			default: 'row',
		},
		wrap: {
			type: String as PropType<'wrap' | 'nowrap'>,
			default: 'wrap',
		},
		flexChild: {
			type: Boolean,
			default: false,
		},
		align: {
			type: String as PropType<
				'start' | 'center' | 'end' | 'stretch' | 'baseline'
			>,
			default: 'start',
		},
		justify: {
			type: String as PropType<
				| 'start'
				| 'center'
				| 'end'
				| 'space-between'
				| 'around'
				| 'evenly'
			>,
			default: 'start',
		},
		noGap: {
			type: Boolean,
			default: false,
		},
	})
	const classes = computed(() => {
		let classes: string[] = []

		if (props.direction == 'row') classes.push('direction-row')
		if (props.direction == 'column') classes.push('direction-column')
		if (props.wrap == 'wrap') classes.push('wrap')
		if (props.wrap == 'nowrap') classes.push('nowrap')
		if (props.flexChild) classes.push('flex-child')
		if (props.align == 'start') classes.push('flex-align-start')
		if (props.align == 'center') classes.push('flex-align-center')
		if (props.align == 'end') classes.push('flex-align-end')
		if (props.align == 'baseline') classes.push('flex-align-baseline')
		if (props.align == 'stretch') classes.push('flex-align-stretch') 
		if (props.justify === 'start') classes.push('justify-start')
		if (props.justify === 'center') classes.push('justify-center')
		if (props.justify === 'end') classes.push('justify-end')
		if (props.justify === 'space-between') classes.push('justify-between')
		if (props.justify === 'around') classes.push('justify-around')
		if (props.justify === 'evenly') classes.push('justify-evenly')
		if (props.noGap) classes.push('no-gap')

		return classes.join(' ')
	})
</script>

<style lang="scss">
	.UIGrid {
		display: flex;
		gap: $grid-gap;
		//width: 100%;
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
			width: 100%; //We will check later if we need to remove this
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
