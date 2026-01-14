import { inject, ref, onMounted, computed, watch, nextTick } from 'vue'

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
	const register = inject<(item: any) => number>('accordionRegister')
	const toggle = inject<(index: number) => void>('accordionToggle')
	const isOpenFn = inject<(index: number) => boolean>('accordionIsOpen')
	const index = ref<number>(-1)

	onMounted(() => {
		if (register) {
			index.value = register({})
			if (props.isOpen && toggle && index.value !== -1) {
				nextTick(() => {
					if (!isOpenFn || !isOpenFn(index.value)) {
						toggle(index.value)
					}
				})
			}
		}
	})

	watch(
		() => props.isOpen,
		(shouldBeOpen) => {
			if (index.value !== -1 && toggle && isOpenFn) {
				const currentlyOpen = isOpenFn(index.value)
				if (shouldBeOpen && !currentlyOpen) {
					toggle(index.value)
				} else if (!shouldBeOpen && currentlyOpen) {
					toggle(index.value)
				}
			}
		}
	)

	const isOpen = computed(() => {
		if (index.value === -1 || !isOpenFn) return !!props.isOpen
		return isOpenFn(index.value)
	})

	function toggleAccordion() {
		if (toggle && index.value !== -1) {
			toggle(index.value)
		}
	}

	return {
		isOpen,
		toggleAccordion,
	}
}
