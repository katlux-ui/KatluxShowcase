import { ref, watch, onMounted, onUnmounted, nextTick, type PropType, inject, computed, type Ref } from 'vue'
import { KMODAL_PORTAL_ID_KEY } from '../KModal/KModal.logic'

export interface KDropdownProps {
	isOpen: boolean
	fullWidth: boolean
	anchorEl?: HTMLElement
	teleportTo?: string
	align?: 'left' | 'right'
}

export interface KDropdownEmits {
	(e: 'update:isOpen', value: boolean): void
}

export const KDropdownDefaultProps = {
	isOpen: {
		type: Boolean,
		default: false,
	},
	fullWidth: {
		type: Boolean,
		default: false,
	},
	anchorEl: {
		type: Object as PropType<HTMLElement>,
		default: undefined
	},
	teleportTo: {
		type: String as PropType<string>,
		default: undefined
	},
	align: {
		type: String as PropType<'left' | 'right'>,
		default: 'left'
	}
}

export function useKDropdownLogic(props: KDropdownProps, emit: KDropdownEmits) {
	const modalPortalId = inject<Ref<string | null> | null>(KMODAL_PORTAL_ID_KEY, null)
	const isInModal = computed(() => !!modalPortalId?.value)
	const teleportTarget = computed(() => {
		if (props.teleportTo) return props.teleportTo
		if (isInModal.value && modalPortalId?.value) {
			const targetId = `#${modalPortalId.value}`
			// Safety: if the injected ID is not in the DOM but another modal portal is, use that
			if (typeof document !== 'undefined' && !document.querySelector(targetId)) {
				const activePortal = document.querySelector('.modal-portal')
				if (activePortal && activePortal.id) return `#${activePortal.id}`
			}
			return targetId
		}
		return 'body'
	})

	const open = ref(false)
	const dropdownRect = ref({ top: 0, left: 0, right: 0, width: 0 })

	const clickoutside = () => {
		open.value = false
		emit('update:isOpen', open.value)
	}

	const updatePosition = () => {
		try {
			if (props.anchorEl) {
				const el = (props.anchorEl as any).$el || props.anchorEl
				if (el && typeof el.getBoundingClientRect === 'function') {
					const rect = el.getBoundingClientRect()

					if (teleportTarget.value === 'body' || teleportTarget.value === undefined) {
						dropdownRect.value = {
							top: rect.bottom + window.scrollY,
							left: rect.left + window.scrollX,
							right: document.documentElement.clientWidth - rect.right + window.scrollX,
							width: rect.width
						}
					} else {
						// Inside a modal or custom portal. We MUST subtract the portal's own offset 
						// from the viewport-relative coordinates because the portal itself 
						// is usually fixed or relative in the top layer.
						const portalEl = document.querySelector(teleportTarget.value)
						const portalRect = portalEl ? portalEl.getBoundingClientRect() : { top: 0, left: 0 }
						const portalWidth = portalEl ? portalEl.clientWidth : document.documentElement.clientWidth

						dropdownRect.value = {
							top: rect.bottom - portalRect.top,
							left: rect.left - portalRect.left,
							right: portalWidth - (rect.right - portalRect.left),
							width: rect.width
						}
					}
				}
			}
		} catch (e) {
			console.error('[KDropdown] Failed to update position', e)
		}
	}

	// Dynamic positioning on scroll/resize
	const onScrollResize = () => {
		if (open.value) {
			updatePosition()
		}
	}

	watch(
		() => props.isOpen,
		(newValue) => {
			if (newValue) {
				updatePosition()
				// Use nextTick to ensure the opening click event is completely finished
				// before mounting the dropdown and its click-outside directive
				nextTick(() => {
					open.value = true
				})
			} else {
				open.value = false
			}
		},
		{ immediate: true }
	)

	watch(
		() => props.anchorEl,
		() => {
			if (open.value) {
				updatePosition()
			}
		}
	)

	onMounted(() => {
		// Just attach listeners. Initial 'open' state is handled by the immediate watch above.
		window.addEventListener('scroll', onScrollResize, true)
		window.addEventListener('resize', onScrollResize)
	})

	onUnmounted(() => {
		window.removeEventListener('scroll', onScrollResize, true)
		window.removeEventListener('resize', onScrollResize)
	})

	return {
		open,
		dropdownRect,
		clickoutside,
		teleportTarget,
		isInModal,
		updatePosition
	}
}
