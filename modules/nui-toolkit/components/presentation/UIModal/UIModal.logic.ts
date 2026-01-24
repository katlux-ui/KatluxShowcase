import { ref } from 'vue'

export interface UIModalProps { }
export const UIModalDefaultProps = {}

export function useUIModalLogic(props: UIModalProps) {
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
