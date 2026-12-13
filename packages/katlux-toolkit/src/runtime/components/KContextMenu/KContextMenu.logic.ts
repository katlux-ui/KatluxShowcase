import { ref, watch, onMounted, onUnmounted, getCurrentInstance, nextTick, type PropType, inject, computed, type Ref } from 'vue'
import type { DomTargetLike, KContextMenuProps, KContextMenuEmits } from '@katlux/toolkit/types'
import { KMODAL_PORTAL_ID_KEY } from '../KModal/KModal.logic'
import { resolveElement, resolveModalTeleportTarget } from '../../utils/dom'

export type { KContextMenuProps, KContextMenuEmits } from '@katlux/toolkit/types'

export const KContextMenuDefaultProps = {
	isOpen: {
		type: Boolean,
		default: false,
	},
	x: {
		type: Number,
		default: undefined,
	},
	y: {
		type: Number,
		default: undefined,
	},
	teleportTo: {
		type: String as PropType<string>,
		default: undefined
	},
	target: {
		type: [String, Object] as PropType<string | DomTargetLike>,
		default: undefined
	}
}

export function useKContextMenuLogic(props: KContextMenuProps, emit: KContextMenuEmits) {
	const modalPortalId = getCurrentInstance() ? inject<Ref<string | null> | null>(KMODAL_PORTAL_ID_KEY, null) : null
	const isInModal = computed(() => !!modalPortalId?.value)
	const isMounted = ref(false)
	const open = ref(false)
	const teleportTarget = computed(() => {
		// Track mount/open transitions so portal host lookup re-runs after parent modal DOM mounts
		void isMounted.value
		void open.value
		return resolveModalTeleportTarget(props.teleportTo, modalPortalId)
	})

	const sourceRef = ref<DomTargetLike>(null)
	const menuRef = ref<DomTargetLike>(null)
	const localX = ref(0)
	const localY = ref(0)

	const menuRect = ref({
		top: 0,
		left: 0,
		maxHeight: 500,
	})

	let openRequestId = 0
	const focusRequestId = ref(0)

	const clickoutside = () => {
		openRequestId++
		open.value = false
		emit('update:isOpen', false)
	}

	const closeMenu = () => {
		const wasOpen = open.value
		openRequestId++
		open.value = false
		emit('update:isOpen', false)
		if (wasOpen) {
			focusRequestId.value++
		}
	}

	const updatePosition = () => {
		if (typeof document === 'undefined') return
		try {
			const viewportWidth = document.documentElement.clientWidth
			const viewportHeight = document.documentElement.clientHeight
			
			let left = props.x !== undefined ? props.x : localX.value
			let top = props.y !== undefined ? props.y : localY.value
			
			const menuEl = resolveElement(menuRef.value)
			if (menuEl && typeof menuEl.getBoundingClientRect === 'function') {
				const rect = menuEl.getBoundingClientRect()
				if (left + rect.width > viewportWidth) left = viewportWidth - rect.width - 8
				if (top + rect.height > viewportHeight) top = viewportHeight - rect.height - 8
				
				left = Math.max(8, left)
				top = Math.max(8, top)
			}
			
			menuRect.value = {
				top,
				left,
				maxHeight: Math.min(viewportHeight - 16, 500),
			}
		} catch (e) {
			console.error('[KContextMenu] Failed to update position', e)
		}
	}

	const repositionOnScroll = () => {
		if (open.value) {
			clickoutside() // Context menus usually close on scroll
		}
	}

	const onContextMenu = (event: MouseEvent) => {
		event.preventDefault()
		event.stopPropagation()

		openRequestId++
		localX.value = event.clientX
		localY.value = event.clientY
		open.value = true
		emit('update:isOpen', true)
		nextTick(() => {
			updatePosition()
		})
	}

	let boundElement: HTMLElement | null = null

	const setupTriggerListener = () => {
		if (typeof document === 'undefined') return

		if (boundElement) {
			boundElement.removeEventListener('contextmenu', onContextMenu)
			boundElement = null
		}

		if (props.x !== undefined || props.y !== undefined) {
			return
		}

		if (props.target) {
			if (typeof props.target === 'string') {
				boundElement = document.querySelector(props.target)
			} else {
				boundElement = resolveElement(props.target)
			}
		} else if (sourceRef.value) {
			const rawSource = sourceRef.value
			boundElement = (rawSource as { parentElement?: HTMLElement | null }).parentElement ?? resolveElement(rawSource)?.parentElement ?? null
		}

		if (boundElement && typeof boundElement.addEventListener === 'function') {
			boundElement.addEventListener('contextmenu', onContextMenu)
		}
	}

	watch(() => [props.target, sourceRef.value, props.x, props.y], () => {
		setupTriggerListener()
	})

	watch(
		() => props.isOpen,
		(newValue) => {
			const requestId = ++openRequestId
			if (newValue) {
				updatePosition()
				nextTick(() => {
					if (requestId === openRequestId && props.isOpen) {
						open.value = true
						nextTick(() => {
							if (requestId === openRequestId && open.value) {
								updatePosition()
							}
						})
					}
				})
			} else {
				open.value = false
			}
		},
		{ immediate: true }
	)

	watch(
		() => [props.x, props.y],
		() => {
			if (open.value) {
				updatePosition()
			}
		}
	)

	if (getCurrentInstance()) {
		onMounted(() => {
			isMounted.value = true
			if (typeof window !== 'undefined') {
				window.addEventListener('scroll', repositionOnScroll, true)
			}
			nextTick(() => {
				setupTriggerListener()
			})
		})

		onUnmounted(() => {
			if (typeof window !== 'undefined') {
				window.removeEventListener('scroll', repositionOnScroll, true)
			}
			if (boundElement) {
				boundElement.removeEventListener('contextmenu', onContextMenu)
			}
		})
	}

	return {
		open,
		sourceRef,
		menuRef,
		menuRect,
		clickoutside,
		closeMenu,
		focusRequestId,
		onContextMenu,
		teleportTarget,
		isInModal,
		updatePosition
	}
}
