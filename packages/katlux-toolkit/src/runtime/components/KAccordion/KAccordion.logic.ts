import { ref, provide, watch, getCurrentInstance, type PropType } from 'vue'
import type { KAccordionProps, KAccordionEmits } from '@katlux/toolkit/types'

export type { KAccordionProps, KAccordionEmits } from '@katlux/toolkit/types'

export const KAccordionDefaultProps = {
	multiOpen: {
		type: Boolean,
		default: false,
	},
	modelValue: {
		type: [String, Number, Array] as PropType<string | string[] | number | number[]>,
		default: undefined,
	},
}

export function useKAccordionLogic(props: KAccordionProps = {}, emit?: KAccordionEmits) {
	function parseModelValue(val: KAccordionProps['modelValue'] | null): string[] {
		if (val === undefined || val === null) return []
		if (Array.isArray(val)) return val.map(String)
		return [String(val)]
	}

	const openIds = ref<string[]>(parseModelValue(props.modelValue))
	const items = ref<Map<string, Record<string, unknown>>>(new Map())

	watch(
		() => props.modelValue,
		(newVal) => {
			if (newVal !== undefined) {
				const parsed = parseModelValue(newVal)
				if (JSON.stringify(parsed) !== JSON.stringify(openIds.value)) {
					openIds.value = parsed
				}
			}
		},
		{ deep: true }
	)

	function registerItem(id: string, item: Record<string, unknown>) {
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
			const emitted = Array.isArray(props.modelValue) ? [...openIds.value] : openIds.value
			emit?.('update:modelValue', emitted)
			emit?.('change', emitted)
		} else {
			if (openIds.value[0] === id) {
				openIds.value = []
			} else {
				openIds.value = [id]
			}
			const emitted = Array.isArray(props.modelValue) ? [...openIds.value] : (openIds.value[0] ?? null)
			emit?.('update:modelValue', emitted)
			emit?.('change', emitted)
		}
	}

	function isOpen(id: string) {
		return openIds.value.includes(id)
	}

	if (getCurrentInstance()) {
		provide('accordionRegister', registerItem)
		provide('accordionToggle', toggleItem)
		provide('accordionIsOpen', isOpen)
	}

	return {
		openIds,
		toggleItem,
		isOpen,
	}
}
