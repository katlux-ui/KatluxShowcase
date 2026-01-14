import { ref, provide } from 'vue'

export interface UIAccordionProps {
	multiOpen?: boolean
}

export const UIAccordionDefaultProps = {
	multiOpen: {
		type: Boolean,
	},
}

export function useUIAccordionLogic(props: UIAccordionProps) {
	const openIndexes = ref<number[]>([])
	const items = ref<any[]>([])

	function registerItem(item: any) {
		items.value.push(item)
		return items.value.length - 1 // index
	}

	function toggleItem(index: number) {
		if (props.multiOpen) {
			if (openIndexes.value.includes(index)) {
				openIndexes.value = openIndexes.value.filter((i) => i !== index)
			} else {
				openIndexes.value.push(index)
			}
		} else {
			if (openIndexes.value[0] === index) {
				openIndexes.value = []
			} else {
				openIndexes.value = [index]
			}
		}
	}

	function isOpen(index: number) {
		return openIndexes.value.includes(index)
	}

	provide('accordionRegister', registerItem)
	provide('accordionToggle', toggleItem)
	provide('accordionIsOpen', isOpen)

	return {}
}
