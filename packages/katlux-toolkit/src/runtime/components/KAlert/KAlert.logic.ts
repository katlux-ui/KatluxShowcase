import { ref, computed, watch } from 'vue'
import type { KAlertType, KAlertProps, KAlertEmits } from '@katlux/toolkit/types'

export type { KAlertType, KAlertProps, KAlertEmits } from '@katlux/toolkit/types'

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
