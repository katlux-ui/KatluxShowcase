import { ref, provide, useSlots, computed, Fragment, isVNode, type VNode, watch } from 'vue'

export interface KTabsProps { }
export const KTabsDefaultProps = {}

export function useKTabsLogic() {
	// Track open indexes (array for multi, single value for single)
	const openIndexes = ref<number[]>([])
	let slots: any = null
	try {
		slots = useSlots()
	} catch (e) {
		// Fallback for isolated unit tests outside setup()
	}

	const items = computed(() => {
		if (!slots?.default) return []
		const vnodes = slots.default()
		const tabs: any[] = []

		const processVNode = (vnode: VNode) => {
			if (vnode.type === Fragment && Array.isArray(vnode.children)) {
				vnode.children.forEach((child) => {
					if (isVNode(child)) processVNode(child)
				})
			} else if (vnode.props && 'title' in vnode.props) {
				tabs.push({ title: vnode.props.title, ...vnode.props })
			}
		}

		vnodes.forEach(processVNode)
		return tabs
	})

	watch(items, (newItems) => {
		if (openIndexes.value.length === 0) {
			newItems.forEach((item, index) => {
				if (item.isOpen === true || item.isOpen === 'true' || item.isOpen === '') {
					openIndexes.value.push(index)
				}
			})
		}
	}, { immediate: true })

	let registerCount = 0
	function registerItem(item: any) {
		return registerCount++
	}
	function toggleItem(index: number) {
		openIndexes.value = [index]
	}
	function isOpen(index: number) {
		return openIndexes.value.includes(index)
	}

	try {
		provide('tabRegister', registerItem)
		provide('tabToggle', toggleItem)
		provide('tabIsOpen', isOpen)
	} catch (e) {
		// Ignore provider warnings during isolated testing
	}

	return {
		items,
		toggleItem,
		isOpen
	}
}
