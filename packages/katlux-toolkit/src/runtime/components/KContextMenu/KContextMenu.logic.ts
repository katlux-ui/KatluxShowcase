import { ref, watch, onMounted, onUnmounted, nextTick, type PropType, inject, computed, type Ref } from 'vue'
import { KMODAL_PORTAL_ID_KEY } from '../KModal/KModal.logic'

export interface KContextMenuProps {
	isOpen: boolean
	x?: number
	y?: number
	teleportTo?: string
	target?: string | HTMLElement
}

export interface KContextMenuEmits {
	(e: 'update:isOpen', value: boolean): void
}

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
		type: [String, Object] as PropType<string | HTMLElement>,
		default: undefined
	}
}

export function useKContextMenuLogic(props: KContextMenuProps, emit: KContextMenuEmits) {
	const modalPortalId = inject<Ref<string | null> | null>(KMODAL_PORTAL_ID_KEY, null)
	const isInModal = computed(() => !!modalPortalId?.value)
	const teleportTarget = computed(() => {
		if (props.teleportTo) return props.teleportTo
		if (isInModal.value && modalPortalId?.value) {
			const targetId = `#${modalPortalId.value}`
			if (typeof document !== 'undefined' && !document.querySelector(targetId)) {
				const activePortal = document.querySelector('.modal-portal')
				if (activePortal && activePortal.id) return `#${activePortal.id}`
			}
			return targetId
		}
		return 'body'
	})

	const open = ref(false)
	const sourceRef = ref<HTMLElement | null>(null)
	const menuRef = ref<HTMLElement | null>(null)
	const localX = ref(0)
	const localY = ref(0)

	const menuRect = ref({
		top: 0,
		left: 0,
		maxHeight: 500,
	})

	let openRequestId = 0

	const closeMenu = () => {
		openRequestId++
		open.value = false
		emit('update:isOpen', false)
	}

	const clickoutside = closeMenu

	const updatePosition = () => {
		if (typeof document === 'undefined') return
		try {
			const viewportWidth = document.documentElement.clientWidth
			const viewportHeight = document.documentElement.clientHeight
			
			let left = props.x !== undefined ? props.x : localX.value
			let top = props.y !== undefined ? props.y : localY.value
			
			if (menuRef.value) {
				const rect = menuRef.value.getBoundingClientRect()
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
				boundElement = props.target
			}
		} else if (sourceRef.value) {
			boundElement = sourceRef.value.parentElement
		}

		if (boundElement) {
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

	onMounted(() => {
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

	return {
		open,
		sourceRef,
		menuRef,
		menuRect,
		clickoutside,
		closeMenu,
		teleportTarget,
		isInModal,
		updatePosition
	}
}
