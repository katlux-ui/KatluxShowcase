import { ref, computed } from 'vue'
export type KAlertType = 'info' | 'success' | 'warning' | 'danger'

export interface KAlertProps {
	type?: KAlertType
	title?: string
	dismissible?: boolean
	icon?: string
	hideIcon?: boolean
}

export const KAlertDefaultProps: KAlertProps = {
	type: 'info',
	dismissible: false,
	hideIcon: false
}

export function useKAlertLogic(props: KAlertProps, emit: (event: 'dismiss') => void) {
	const visible = ref(true)

	function dismiss() {
		visible.value = false
		emit('dismiss')
	}

	const iconMap: Record<KAlertType, string> = {
		info: 'info',
		success: 'check',
		warning: 'warning',
		danger: 'close'
	}

	const icon = computed(() => {
		if (props.hideIcon) return ''
		if (props.icon !== undefined) return props.icon
		return iconMap[props.type ?? 'info']
	})

	return { visible, dismiss, icon }
}
