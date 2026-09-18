import { ref, provide, computed, watch } from 'vue'

export const KMODAL_PORTAL_ID_KEY = 'KMODAL_PORTAL_ID'

export interface KModalProps {
	modelValue?: boolean
	closeOnOutsideClick?: boolean
}
export const KModalDefaultProps = {
	modelValue: {
		type: Boolean,
		default: undefined
	},
	closeOnOutsideClick: {
		type: Boolean,
		default: true
	}
}

export type KModalEmits = (e: 'update:modelValue', value: boolean) => void

export function useKModalLogic(props: KModalProps, stableId: string, emit?: KModalEmits) {
	const modalId = computed(() => stableId)
	try {
		provide(KMODAL_PORTAL_ID_KEY, modalId)
	} catch (e) {}

	const internalOpened = ref(props.modelValue ?? false)

	watch(() => props.modelValue, (newVal) => {
		if (newVal !== undefined) {
			internalOpened.value = newVal
		}
	})

	const opened = computed({
		get: () => internalOpened.value,
		set: (val: boolean) => {
			if (internalOpened.value !== val) {
				internalOpened.value = val
				emit?.('update:modelValue', val)
			}
		}
	})

	function openModal() {
		opened.value = true
	}
	function closeModal() {
		opened.value = false
	}

	return {
		modalId,
		opened,
		openModal,
		closeModal
	}
}
