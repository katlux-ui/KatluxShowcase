import { inject, onMounted, computed, watch, nextTick, onUnmounted } from 'vue'
import type { KAccordionItemProps } from '@katlux/toolkit/types'

export type { KAccordionItemProps } from '@katlux/toolkit/types'

export const KAccordionItemDefaultProps = {
	title: {
		type: String,
		required: true,
	},
	isOpen: {
		type: Boolean,
	},
}

export function useKAccordionItemLogic(props: KAccordionItemProps) {
	const register = inject<((id: string, item: Record<string, unknown>) => () => void) | undefined>('accordionRegister', undefined)
	const toggle = inject<((id: string) => void) | undefined>('accordionToggle', undefined)
	const isOpenFn = inject<((id: string) => boolean) | undefined>('accordionIsOpen', undefined)
	let unregister: (() => void) | null = null

	onMounted(() => {
		if (register) {
			unregister = register(props.title, {})
			if (props.isOpen && toggle) {
				nextTick(() => {
					if (!isOpenFn || !isOpenFn(props.title)) {
						toggle(props.title)
					}
				})
			}
		}
	})

	onUnmounted(() => {
		if (unregister) {
			unregister()
		}
	})

	watch(
		() => props.isOpen,
		(shouldBeOpen) => {
			if (toggle && isOpenFn) {
				const currentlyOpen = isOpenFn(props.title)
				if (shouldBeOpen && !currentlyOpen) {
					toggle(props.title)
				} else if (!shouldBeOpen && currentlyOpen) {
					toggle(props.title)
				}
			}
		}
	)

	const isOpen = computed(() => {
		if (!isOpenFn) return !!props.isOpen
		return isOpenFn(props.title)
	})

	function toggleAccordion() {
		if (toggle) {
			toggle(props.title)
		}
	}

	return {
		isOpen,
		toggleAccordion,
	}
}
