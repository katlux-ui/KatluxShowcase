import { computed, type PropType } from 'vue'

export interface KGridProps {
	direction?: 'row' | 'column'
	wrap?: 'wrap' | 'nowrap'
	flexChild?: boolean
	align?: 'start' | 'center' | 'end' | 'stretch' | 'baseline'
	justify?: 'start' | 'center' | 'end' | 'space-between' | 'around' | 'evenly'
	noGap?: boolean
}

export const KGridDefaultProps = {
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
		type: String as PropType<'start' | 'center' | 'end' | 'stretch' | 'baseline'>,
		default: 'start',
	},
	justify: {
		type: String as PropType<'start' | 'center' | 'end' | 'space-between' | 'around' | 'evenly'>,
		default: 'start',
	},
	noGap: {
		type: Boolean,
		default: false,
	},
}

export function useKGridLogic(props: KGridProps) {
	const classes = computed(() => {
		const classesList: string[] = []

		if (props.direction == 'row') classesList.push('direction-row')
		if (props.direction == 'column') classesList.push('direction-column')
		if (props.wrap == 'wrap') classesList.push('wrap')
		if (props.wrap == 'nowrap') classesList.push('nowrap')
		if (props.flexChild) classesList.push('flex-child')
		if (props.align == 'start') classesList.push('flex-align-start')
		if (props.align == 'center') classesList.push('flex-align-center')
		if (props.align == 'end') classesList.push('flex-align-end')
		if (props.align == 'baseline') classesList.push('flex-align-baseline')
		if (props.align == 'stretch') classesList.push('flex-align-stretch')
		if (props.justify === 'start') classesList.push('justify-start')
		if (props.justify === 'center') classesList.push('justify-center')
		if (props.justify === 'end') classesList.push('justify-end')
		if (props.justify === 'space-between') classesList.push('justify-between')
		if (props.justify === 'around') classesList.push('justify-around')
		if (props.justify === 'evenly') classesList.push('justify-evenly')
		if (props.noGap) classesList.push('no-gap')

		return classesList.join(' ')
	})

	return {
		classes,
	}
}
