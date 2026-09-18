import { ref, computed, watch } from 'vue'
export type KAlertType = 'info' | 'success' | 'warning' | 'danger'

export interface KAlertProps {
	modelValue?: boolean
	type?: KAlertType
	title?: string
	dismissible?: boolean
	icon?: string
	hideIcon?: boolean
}

export interface KAlertEmits {
	(e: 'update:modelValue', value: boolean): void
	(e: 'dismiss'): void
}

export const KAlertDefaultProps: KAlertProps = {
	modelValue: true,
	type: 'info',
	dismissible: false,
	hideIcon: false
}

export function useKAlertLogic(
	props: KAlertProps,
	emit: ((event: 'update:modelValue', value: boolean) => void) & ((event: 'dismiss') => void) | ((event: any, ...args: any[]) => void)
) {
	const visible = ref(props.modelValue ?? true)

	watch(
		() => props.modelValue,
		(newVal) => {
			if (newVal !== undefined) {
				visible.value = newVal
			}
		}
	)

	function dismiss() {
		visible.value = false
		emit('update:modelValue', false)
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
