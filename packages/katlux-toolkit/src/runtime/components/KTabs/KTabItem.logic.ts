import { inject, ref, computed, watch, onUnmounted, type PropType } from 'vue'
import type { KTabItemProps } from '@katlux/toolkit/types'

export type { KTabItemProps } from '@katlux/toolkit/types'

export const KTabItemDefaultProps = {
	title: {
		type: String,
		required: true,
	},
	isOpen: {
		type: Boolean,
	},
	name: {
		type: String,
		default: undefined,
	},
	value: {
		type: [String, Number] as PropType<string | number>,
		default: undefined,
	},
}

export function useKTabItemLogic(props: KTabItemProps) {
	const register = inject<(item: any) => number>('tabRegister')
	const unregister = inject<(item: any) => void>('tabUnregister')
	const getIndex = inject<(item: any) => number>('tabGetIndex')
	const toggle = inject<(index: number) => void>('tabToggle')
	const isOpenFn = inject<(index: number) => boolean>('tabIsOpen')
	const isControlled = inject<() => boolean>('tabIsControlled', () => false)
	const index = ref<number>(-1)

	if (register) {
		index.value = register(props)
		if (props.isOpen && toggle && index.value !== -1 && !isControlled()) {
			if (!isOpenFn || !isOpenFn(index.value)) {
				toggle(index.value)
			}
		}
	}

	watch(() => props.isOpen, (newVal) => {
		const currentIndex = getIndex ? getIndex(props) : index.value
		if (newVal && toggle && currentIndex !== -1) {
			toggle(currentIndex)
		}
	})

	onUnmounted(() => {
		if (unregister) {
			unregister(props)
		}
	})

	const isOpen = computed(() => {
		const currentIndex = getIndex ? getIndex(props) : index.value
		if (currentIndex === -1 || !isOpenFn) return !!props.isOpen
		return isOpenFn(currentIndex)
	})

	function toggleTab() {
		const currentIndex = getIndex ? getIndex(props) : index.value
		if (toggle && currentIndex !== -1) {
			toggle(currentIndex)
		}
	}

	return {
		isOpen,
		toggleTab
	}
}
