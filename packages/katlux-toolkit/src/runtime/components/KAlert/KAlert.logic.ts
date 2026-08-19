export type KAlertType = 'info' | 'success' | 'warning' | 'danger'

export interface KAlertProps {
	type?: KAlertType
	title?: string
	dismissible?: boolean
	dismissAriaLabel?: string
}

export const KAlertDefaultProps: KAlertProps = {
	type: 'info',
	dismissible: false
}

export function useKAlertLogic(props: KAlertProps, emit: (event: 'dismiss') => void) {
	const visible = ref(true)

	function dismiss() {
		visible.value = false
		emit('dismiss')
	}

	const iconMap: Record<KAlertType, string> = {
		info: 'ℹ️',
		success: '✅',
		warning: '⚠️',
		danger: '❌'
	}

	const icon = computed(() => iconMap[props.type ?? 'info'])

	return { visible, dismiss, icon }
}
