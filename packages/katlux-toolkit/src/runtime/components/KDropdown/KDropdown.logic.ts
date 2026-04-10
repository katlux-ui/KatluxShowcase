import { ref, watch, onMounted, onUnmounted, nextTick, type PropType } from 'vue'

export interface KDropdownProps {
	isOpen: boolean
	fullWidth: boolean
	anchorEl?: HTMLElement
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
	}
}

export function useKDropdownLogic(props: KDropdownProps, emit: KDropdownEmits) {
	const open = ref(false)
	const dropdownRect = ref({ top: 0, left: 0, width: 0 })

	const clickoutside = () => {
		open.value = false
		emit('update:isOpen', open.value)
	}

	const updatePosition = async () => {
		await nextTick()
		if (props.anchorEl) {
			const rect = props.anchorEl.getBoundingClientRect()
			dropdownRect.value = {
				top: rect.bottom + window.scrollY,
				left: rect.left + window.scrollX,
				width: rect.width
			}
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
			open.value = newValue
			if (newValue) {
				updatePosition()
			}
		}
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
		open.value = props.isOpen
		if (open.value) {
			updatePosition()
		}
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
	}
}
