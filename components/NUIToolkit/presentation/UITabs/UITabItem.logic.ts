import { inject, ref, computed } from 'vue'

export interface UITabItemProps {
	title: string
	isOpen?: boolean
}

export const UITabItemDefaultProps = {
	title: {
		type: String,
		required: true,
	},
	isOpen: {
		type: Boolean,
	},
}

export function useUITabItemLogic(props: UITabItemProps) {
	const register = inject<(item: any) => number>('tabRegister')
	const toggle = inject<(index: number) => void>('tabToggle')
	const isOpenFn = inject<(index: number) => boolean>('tabIsOpen')
	const index = ref<number>(-1)

	if (register) {
		index.value = register(props)
		if (props.isOpen && toggle && index.value !== -1) {
			if (!isOpenFn || !isOpenFn(index.value)) {
				toggle(index.value)
			}
		}
	}

	const isOpen = computed(() => {
		if (index.value === -1 || !isOpenFn) return !!props.isOpen
		return isOpenFn(index.value)
	})

	function toggleTab() {
		if (toggle && index.value !== -1) {
			toggle(index.value)
		}
	}

	return {
		isOpen,
		toggleTab
	}
}
