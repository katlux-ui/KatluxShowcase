import { ref } from 'vue'

export interface KModalProps { }
export const KModalDefaultProps = {}

export function useUIModalLogic(props: KModalProps) {
	const opened = ref(false)
	function openModal() {
		opened.value = true
	}
	function closeModal() {
		opened.value = false
	}

	return {
		opened,
		openModal,
		closeModal
	}
}
