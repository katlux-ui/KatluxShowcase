import { inject, ref, computed, watch, onUnmounted, getCurrentInstance, type PropType } from 'vue'
import type { KTabItemProps, IKTabRegisteredItem } from '@katlux/toolkit/types'

export type { KTabItemProps, IKTabRegisteredItem } from '@katlux/toolkit/types'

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
	const hasInstance = !!getCurrentInstance()
	const register = hasInstance ? inject<((item: IKTabRegisteredItem) => number) | undefined>('tabRegister', undefined) : undefined
	const unregister = hasInstance ? inject<((item: IKTabRegisteredItem) => void) | undefined>('tabUnregister', undefined) : undefined
	const getIndex = hasInstance ? inject<((item: IKTabRegisteredItem) => number) | undefined>('tabGetIndex', undefined) : undefined
	const toggle = hasInstance ? inject<((index: number) => void) | undefined>('tabToggle', undefined) : undefined
	const isOpenFn = hasInstance ? inject<((index: number) => boolean) | undefined>('tabIsOpen', undefined) : undefined
	const isControlled = hasInstance ? inject<() => boolean>('tabIsControlled', () => false) : (() => false)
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

	if (hasInstance) {
		onUnmounted(() => {
			if (unregister) {
				unregister(props)
			}
		})
	}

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
