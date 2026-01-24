import { inject, ref, onMounted, computed, watch, nextTick, onUnmounted } from 'vue'

export interface UIAccordionItemProps {
	title: string
	isOpen?: boolean
}

export const UIAccordionItemDefaultProps = {
	title: {
		type: String,
		required: true,
	},
	isOpen: {
		type: Boolean,
	},
}

export function useUIAccordionItemLogic(props: UIAccordionItemProps) {
	const register = inject<(id: string, item: any) => () => void>('accordionRegister')
	const toggle = inject<(id: string) => void>('accordionToggle')
	const isOpenFn = inject<(id: string) => boolean>('accordionIsOpen')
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
