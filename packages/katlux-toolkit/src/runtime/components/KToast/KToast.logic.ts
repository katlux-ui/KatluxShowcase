import { watch, onScopeDispose, type PropType } from 'vue'

export type KToastType = 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'error' | 'default'

export interface KToastProps {
	modelValue: boolean
	text?: string
	timeout?: number
	teleport?: boolean
	type?: KToastType
}

export const KToastDefaultProps = {
	modelValue: {
		type: Boolean,
		default: false
	},
	text: {
		type: String,
		default: ''
	},
	timeout: {
		type: Number,
		default: 3000
	},
	teleport: {
		type: Boolean,
		default: false
	},
	type: {
		type: String as PropType<KToastType>,
		default: 'info'
	}
}

export function useKToastLogic(props: KToastProps, emit: any) {
	let timeoutId: any = null

	const stopTimeout = () => {
		if (timeoutId) {
			clearTimeout(timeoutId)
			timeoutId = null
		}
	}

	const startTimeout = () => {
		stopTimeout()
		if (props.timeout && props.timeout > 0 && props.modelValue) {
			timeoutId = setTimeout(() => {
				timeoutId = null
				emit('update:modelValue', false)
			}, props.timeout)
		}
	}

	watch(() => props.modelValue, (val) => {
		if (val) {
			startTimeout()
		} else {
			stopTimeout()
		}
	}, { immediate: true })

	watch(() => props.timeout, () => {
		if (props.modelValue) startTimeout()
	})

	try {
		onScopeDispose(() => {
			stopTimeout()
		})
	} catch {
		// Outside effect scope (e.g. tests)
	}

	return {
		startTimeout,
		stopTimeout
	}
}
