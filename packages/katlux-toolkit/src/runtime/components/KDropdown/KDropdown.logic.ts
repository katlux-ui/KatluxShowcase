import { ref, watch, onMounted, onUnmounted, nextTick, type PropType, inject, computed, type Ref } from 'vue'
import { KMODAL_PORTAL_ID_KEY } from '../KModal/KModal.logic'

export type KDropdownDirection = 'auto' | 'bottom' | 'top' | 'left' | 'right'
export type KDropdownAlign = 'left' | 'right' | 'top' | 'bottom'

export interface KDropdownProps {
	isOpen: boolean
	fullWidth: boolean
	anchorEl?: HTMLElement
	teleportTo?: string
	align?: KDropdownAlign
	direction?: KDropdownDirection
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
		type: String as PropType<KDropdownAlign>,
		default: 'left'
	},
	direction: {
		type: String as PropType<KDropdownDirection>,
		default: 'auto'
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
	const dropdownRect = ref({
		top: 0,
		left: 0,
		right: 0,
		bottom: 0,
		width: 0,
		height: 0,
		maxHeight: 300,
		resolvedDirection: 'bottom' as 'top' | 'bottom' | 'left' | 'right',
		resolvedAlign: 'left' as 'left' | 'right' | 'top' | 'bottom',
	})

	const clickoutside = () => {
		open.value = false
		emit('update:isOpen', open.value)
	}

	/**
	 * Resolves which direction to open by comparing available space on each side.
	 * 'auto' (default): opens toward whichever side has MORE room.
	 * Forced values fall back to the opposite if the requested side has less space.
	 */
	function resolveDirection(
		rect: DOMRect,
		viewportWidth: number,
		viewportHeight: number,
		requested: KDropdownDirection
	): 'top' | 'bottom' | 'left' | 'right' {
		const spaceBelow = viewportHeight - rect.bottom
		const spaceAbove = rect.top
		const spaceRight = viewportWidth - rect.right
		const spaceLeft = rect.left

		if (requested === 'auto') {
			// Simply open toward whichever vertical side has more room
			return spaceBelow >= spaceAbove ? 'bottom' : 'top'
		}

		// Forced direction — fall back to opposite if the other side has more room
		if (requested === 'bottom') return spaceBelow >= spaceAbove ? 'bottom' : 'top'
		if (requested === 'top') return spaceAbove >= spaceBelow ? 'top' : 'bottom'
		if (requested === 'right') return spaceRight >= spaceLeft ? 'right' : 'left'
		if (requested === 'left') return spaceLeft >= spaceRight ? 'left' : 'right'
		return 'bottom'
	}

	/**
	 * Resolves the secondary alignment (cross-axis) based on available space.
	 * For vertical directions (top/bottom): aligns left or right.
	 * For horizontal directions (left/right): aligns top or bottom.
	 */
	function resolveAlign(
		rect: DOMRect,
		viewportWidth: number,
		viewportHeight: number,
		direction: 'top' | 'bottom' | 'left' | 'right',
		requested: KDropdownAlign
	): 'left' | 'right' | 'top' | 'bottom' {
		const isVertical = direction === 'top' || direction === 'bottom'

		if (isVertical) {
			// Default align for vertical: left
			const preferLeft = requested !== 'right'
			const spaceRight = viewportWidth - rect.left // space if left-aligned
			const spaceLeft = rect.right // space if right-aligned
			if (preferLeft) {
				// Can we left-align (enough space to the right of anchor)?
				return spaceRight > 80 ? 'left' : 'right'
			} else {
				// Can we right-align (enough space to the left of anchor)?
				return spaceLeft > 80 ? 'right' : 'left'
			}
		} else {
			// Horizontal direction: secondary alignment is top or bottom
			// Default for horizontal: top
			const preferTop = requested !== 'bottom'
			const spaceBelow = viewportHeight - rect.top // space if top-aligned
			const spaceAbove = rect.bottom // space if bottom-aligned
			if (preferTop) {
				return spaceBelow > 80 ? 'top' : 'bottom'
			} else {
				return spaceAbove > 80 ? 'bottom' : 'top'
			}
		}
	}

	const updatePosition = () => {
		try {
			if (props.anchorEl) {
				const el = (props.anchorEl as any).$el || props.anchorEl
				if (el && typeof el.getBoundingClientRect === 'function') {
					const rect = el.getBoundingClientRect()
					const viewportWidth = document.documentElement.clientWidth
					const viewportHeight = document.documentElement.clientHeight

					const resolvedDir = resolveDirection(
						rect, viewportWidth, viewportHeight,
						(props.direction ?? 'auto') as KDropdownDirection
					)
					const resolvedAl = resolveAlign(
						rect, viewportWidth, viewportHeight,
						resolvedDir,
						(props.align ?? 'left') as KDropdownAlign
					)

					// Use viewport-relative coords (no scrollX/scrollY) since the preset uses position:fixed.
					// maxHeight: capped at 300px, using actual available space in the resolved direction.
					const spaceBelow = viewportHeight - rect.bottom
					const spaceAbove = rect.top
					const rawSpace = resolvedDir === 'top' ? spaceAbove : spaceBelow
					const maxHeight = Math.min(300, rawSpace - 8)

					if (teleportTarget.value === 'body' || teleportTarget.value === undefined) {
						dropdownRect.value = {
							top: rect.bottom,
							left: rect.left,
							right: document.documentElement.clientWidth - rect.right,
							bottom: document.documentElement.clientHeight - rect.top,
							width: rect.width,
							height: rect.height,
							maxHeight,
							resolvedDirection: resolvedDir,
							resolvedAlign: resolvedAl,
						}
					} else {
						// Inside a modal or custom portal. We MUST subtract the portal's own offset 
						// from the viewport-relative coordinates because the portal itself 
						// is usually fixed or relative in the top layer.
						const portalEl = document.querySelector(teleportTarget.value)
						const portalRect = portalEl ? portalEl.getBoundingClientRect() : { top: 0, left: 0, bottom: 0, right: 0 }
						const portalWidth = portalEl ? portalEl.clientWidth : viewportWidth
						const portalHeight = portalEl ? portalEl.clientHeight : viewportHeight

						dropdownRect.value = {
							top: rect.bottom - portalRect.top,
							left: rect.left - portalRect.left,
							right: portalWidth - (rect.right - portalRect.left),
							bottom: portalHeight - (rect.top - portalRect.top),
							width: rect.width,
							height: rect.height,
							maxHeight,
							resolvedDirection: resolvedDir,
							resolvedAlign: resolvedAl,
						}
					}
				}
			}
		} catch (e) {
			console.error('[KDropdown] Failed to update position', e)
		}
	}

	// Reposition the dropdown on scroll so it follows the anchor element.
	// Since we use position:fixed, viewport-relative coordinates must be
	// recalculated whenever the page scrolls.
	const repositionOnScroll = () => {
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
		// Close the dropdown when the user scrolls (any scroll ancestor).
		// This is cleaner than trying to reposition a fixed overlay.
		window.addEventListener('scroll', repositionOnScroll, true)
	})

	onUnmounted(() => {
		window.removeEventListener('scroll', repositionOnScroll, true)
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
