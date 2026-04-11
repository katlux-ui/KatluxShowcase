import { ref, provide, computed } from 'vue'

export const KMODAL_PORTAL_ID_KEY = 'KMODAL_PORTAL_ID'

export interface KModalProps { }
export const KModalDefaultProps = {}

export function useKModalLogic(props: KModalProps, stableId: string) {
	const modalId = computed(() => stableId)
	provide(KMODAL_PORTAL_ID_KEY, modalId)

	const opened = ref(false)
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
