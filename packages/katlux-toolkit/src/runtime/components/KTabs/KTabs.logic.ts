import { ref, provide, useSlots, getCurrentInstance, computed, Fragment, isVNode, type VNode, watch, type PropType } from 'vue'
import type { KTabsProps, KTabsEmits, IKTabRegisteredItem } from '@katlux/toolkit/types'

export type { KTabsProps, KTabsEmits, KTabsEmitFn, IKTabRegisteredItem } from '@katlux/toolkit/types'

export const KTabsDefaultProps = {
	modelValue: {
		type: [Number, String] as PropType<number | string>,
		default: undefined,
	},
	activeTab: {
		type: [Number, String] as PropType<number | string>,
		default: undefined,
	},
}

export function useKTabsLogic(
	props: KTabsProps = {},
	emit?: KTabsEmits
) {
	// Track open indexes (array for multi, single value for single)
	const openIndexes = ref<number[]>([])
	const registeredItems = ref<IKTabRegisteredItem[]>([])
	const fallbackItems = ref<IKTabRegisteredItem[]>([])

	const hasInstance = !!getCurrentInstance()
	let slots: ReturnType<typeof useSlots> | null = null
	if (hasInstance) {
		try {
			slots = useSlots()
		} catch {
			// Fallback for isolated unit tests outside setup()
		}
	}

	const parsedSlotItems = computed(() => {
		if (!slots?.default) return []
		const vnodes = slots.default()
		const tabs: IKTabRegisteredItem[] = []

		const processVNode = (vnode: VNode) => {
			if (vnode.type === Fragment && Array.isArray(vnode.children)) {
				vnode.children.forEach((child) => {
					if (isVNode(child)) processVNode(child)
				})
			} else if (vnode.props && 'title' in vnode.props) {
				tabs.push({ ...(vnode.props as Record<string, unknown>), title: String(vnode.props.title ?? '') } as IKTabRegisteredItem)
			}
		}

		vnodes.forEach(processVNode)
		return tabs
	})

	const items = computed(() => {
		if (registeredItems.value.length > 0) {
			return registeredItems.value
		}
		if (fallbackItems.value.length > 0) {
			return fallbackItems.value
		}
		if (parsedSlotItems.value.length > 0) {
			return parsedSlotItems.value
		}
		return fallbackItems.value
	})

	const getTargetProp = () => (props.modelValue !== undefined ? props.modelValue : props.activeTab)

	function findIndexForValue(val: number | string | undefined): number {
		if (val === undefined || val === null) return -1

		const allItems = items.value

		// 1. Direct index match if val is a number
		if (typeof val === 'number') {
			if (val >= 0 && (allItems.length === 0 || val < allItems.length)) {
				return val
			}
		}

		// 2. Value or Name match
		const byValueOrName = allItems.findIndex((item) => item.value === val || item.name === val)
		if (byValueOrName !== -1) return byValueOrName

		// 3. Title match
		const byTitle = allItems.findIndex((item) => item.title === val)
		if (byTitle !== -1) return byTitle

		// 4. Numeric string match (e.g. "0", "1")
		if (typeof val === 'string' && /^\d+$/.test(val.trim())) {
			const num = parseInt(val.trim(), 10)
			if (num >= 0 && (allItems.length === 0 || num < allItems.length)) {
				return num
			}
		}

		return -1
	}

	function getValueForIndex(index: number): number | string {
		const allItems = items.value
		const item = allItems[index]
		if (item) {
			if (item.value !== undefined) return item.value
			if (item.name !== undefined) return item.name
		}

		const boundVal = getTargetProp()
		if (typeof boundVal === 'string' && !/^\d+$/.test(boundVal.trim()) && item?.title) {
			return item.title
		}

		return index
	}

	function syncFromProps(): boolean {
		const target = getTargetProp()
		if (target !== undefined) {
			const targetIndex = findIndexForValue(target)
			if (targetIndex !== -1) {
				openIndexes.value = [targetIndex]
				return true
			}
		}
		return false
	}

	// Initialize from props immediately if available
	syncFromProps()

	// Watch props for external reactive changes
	watch(
		() => [props.modelValue, props.activeTab],
		() => {
			const target = getTargetProp()
			if (target !== undefined) {
				const targetIndex = findIndexForValue(target)
				if (targetIndex !== -1 && (openIndexes.value.length !== 1 || openIndexes.value[0] !== targetIndex)) {
					openIndexes.value = [targetIndex]
				}
			}
		}
	)

	watch(items, (newItems) => {
		const synced = syncFromProps()
		if (synced) return

		if (openIndexes.value.length === 0) {
			const firstOpenIndex = newItems.findIndex(
				(item) => item.isOpen === true || item.isOpen === 'true' || item.isOpen === ''
			)
			if (firstOpenIndex !== -1) {
				openIndexes.value = [firstOpenIndex]
			} else if (newItems.length > 0 && getTargetProp() === undefined) {
				openIndexes.value = [0]
			}
		} else if (openIndexes.value.length > 1) {
			openIndexes.value = [openIndexes.value[0]]
		}
	}, { immediate: true })

	function registerItem(item: IKTabRegisteredItem) {
		const existingIdx = registeredItems.value.indexOf(item)
		if (existingIdx !== -1) {
			return existingIdx
		}
		registeredItems.value.push(item)
		const target = getTargetProp()
		if (target !== undefined && (openIndexes.value.length === 0 || openIndexes.value.length > 1)) {
			const targetIndex = findIndexForValue(target)
			if (targetIndex !== -1) {
				openIndexes.value = [targetIndex]
			}
		}
		return registeredItems.value.length - 1
	}

	function unregisterItem(item: IKTabRegisteredItem) {
		const idx = registeredItems.value.indexOf(item)
		if (idx !== -1) {
			registeredItems.value.splice(idx, 1)
			openIndexes.value = openIndexes.value
				.filter(i => i !== idx)
				.map(i => (i > idx ? i - 1 : i))
			if (openIndexes.value.length === 0 && registeredItems.value.length > 0) {
				openIndexes.value = [Math.min(idx, registeredItems.value.length - 1)]
			}
		}
	}

	function getItemIndex(item: IKTabRegisteredItem) {
		return registeredItems.value.indexOf(item)
	}

	function toggleItem(index: number) {
		openIndexes.value = [index]
		const val = getValueForIndex(index)
		emit?.('update:modelValue', val)
		emit?.('update:activeTab', val)
		emit?.('change', val)
	}

	function isOpen(index: number) {
		return openIndexes.value.includes(index)
	}

	const isControlled = () => getTargetProp() !== undefined

	if (hasInstance) {
		provide('tabRegister', registerItem)
		provide('tabUnregister', unregisterItem)
		provide('tabGetIndex', getItemIndex)
		provide('tabToggle', toggleItem)
		provide('tabIsOpen', isOpen)
		provide('tabIsControlled', isControlled)
	}

	function onTabKeyDown(e: KeyboardEvent, index: number): number | undefined {
		const allItems = items.value
		const total = allItems.length
		if (total <= 1) return

		let targetIndex: number

		switch (e.key) {
			case 'ArrowRight':
				e.preventDefault()
				targetIndex = (index + 1) % total
				break
			case 'ArrowLeft':
				e.preventDefault()
				targetIndex = (index - 1 + total) % total
				break
			case 'Home':
				e.preventDefault()
				targetIndex = 0
				break
			case 'End':
				e.preventDefault()
				targetIndex = total - 1
				break
			default:
				return
		}

		if (targetIndex !== -1 && targetIndex !== index) {
			toggleItem(targetIndex)
			return targetIndex
		}
	}

	return {
		items,
		openIndexes,
		toggleItem,
		isOpen,
		onTabKeyDown
	}
}
