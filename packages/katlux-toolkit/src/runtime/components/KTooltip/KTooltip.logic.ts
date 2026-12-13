import { ref, computed, onMounted, onUnmounted, getCurrentInstance, type PropType } from 'vue'
import type { DomTargetLike, KTooltipProps } from '@katlux/toolkit/types'
import { resolveElement } from '../../utils/dom'

export type { KTooltipProps } from '@katlux/toolkit/types'

export const KTooltipDefaultProps = {
	text: {
		type: String,
		default: '',
	},
	position: {
		type: String as PropType<'top' | 'bottom' | 'left' | 'right'>,
		default: 'top',
	},
	disabled: {
		type: Boolean,
		default: false,
	},
}

export function useKTooltipLogic(props: KTooltipProps) {
	const visible = ref(false)
	const wrapperRef = ref<DomTargetLike>(null)
	const coords = ref({ top: 0, left: 0 })

	const updateCoords = (fallbackTarget?: unknown) => {
		const el = resolveElement(wrapperRef.value) ?? resolveElement(fallbackTarget)
		if (!el || typeof el.getBoundingClientRect !== 'function') return
		const rect = el.getBoundingClientRect()
		
		if (props.position === 'top') {
			coords.value = { top: rect.top, left: rect.left + rect.width / 2 }
		} else if (props.position === 'bottom') {
			coords.value = { top: rect.bottom, left: rect.left + rect.width / 2 }
		} else if (props.position === 'left') {
			coords.value = { top: rect.top + rect.height / 2, left: rect.left }
		} else if (props.position === 'right') {
			coords.value = { top: rect.top + rect.height / 2, left: rect.right }
		}
	}

	const showTooltip = (event?: Event) => {
		if (props.disabled) return
		updateCoords(event?.currentTarget)
		visible.value = true
	}

	const hideTooltip = () => {
		visible.value = false
	}

	const handleScroll = () => {
		if (visible.value) {
			hideTooltip()
		}
	}

	if (getCurrentInstance()) {
		onMounted(() => {
			if (typeof window !== 'undefined') {
				window.addEventListener('scroll', handleScroll, true)
			}
		})

		onUnmounted(() => {
			if (typeof window !== 'undefined') {
				window.removeEventListener('scroll', handleScroll, true)
			}
		})
	}

	const tooltipStyle = computed(() => {
		const baseStyle: Record<string, string> = {
			position: 'fixed',
			top: `${coords.value.top}px`,
			left: `${coords.value.left}px`,
			zIndex: '3000',
			pointerEvents: 'none',
		}

		if (props.position === 'top') {
			baseStyle.transform = 'translate(-50%, -100%) translateY(-8px)'
		} else if (props.position === 'bottom') {
			baseStyle.transform = 'translate(-50%, 0) translateY(8px)'
		} else if (props.position === 'left') {
			baseStyle.transform = 'translate(-100%, -50%) translateX(-8px)'
		} else if (props.position === 'right') {
			baseStyle.transform = 'translate(0, -50%) translateX(8px)'
		}

		return baseStyle
	})

	return {
		visible,
		wrapperRef,
		showTooltip,
		hideTooltip,
		tooltipStyle,
	}
}
