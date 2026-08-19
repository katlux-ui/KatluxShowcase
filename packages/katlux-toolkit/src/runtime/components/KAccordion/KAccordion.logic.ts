import { ref, provide } from 'vue'

export interface KAccordionProps {
	multiOpen?: boolean
}

export const KAccordionDefaultProps = {
	multiOpen: {
		type: Boolean,
	},
}

export function useKAccordionLogic(props: KAccordionProps) {
	const openIds = ref<string[]>([])
	const items = ref<Map<string, any>>(new Map())

	function registerItem(id: string, item: any) {
		items.value.set(id, item)
		return () => {
			items.value.delete(id)
		}
	}

	function toggleItem(id: string) {
		if (props.multiOpen) {
			if (openIds.value.includes(id)) {
				openIds.value = openIds.value.filter((i) => i !== id)
			} else {
				openIds.value.push(id)
			}
		} else {
			if (openIds.value[0] === id) {
				openIds.value = []
			} else {
				openIds.value = [id]
			}
		}
	}

	function isOpen(id: string) {
		return openIds.value.includes(id)
	}

	try {
		provide('accordionRegister', registerItem)
		provide('accordionToggle', toggleItem)
		provide('accordionIsOpen', isOpen)
	} catch (e) {}

	return {
		openIds,
		toggleItem,
		isOpen,
	}
}
