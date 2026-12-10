import { watch, onScopeDispose, getCurrentScope, type PropType } from 'vue'
import type { KToastType, KToastProps, KToastEmits } from '@katlux/toolkit/types'

export type { KToastType, KToastPosition, KToastProps, KToastEmits } from '@katlux/toolkit/types'

export const KToastDefaultProps = {
	modelValue: {
		type: Boolean,
		default: false
	},
	text: {
		type: String,
		default: ''
	},
	title: {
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
	},
	pauseOnHover: {
		type: Boolean,
		default: true
	}
}

export function useKToastLogic(props: KToastProps, emit: KToastEmits) {
	let timeoutId: ReturnType<typeof setTimeout> | null = null
	let startTime = 0
	let remaining = props.timeout ?? 3000
	let isPaused = false

	const stopTimeout = () => {
		if (timeoutId) {
			clearTimeout(timeoutId)
			timeoutId = null
		}
		isPaused = false
	}

	const startTimeout = () => {
		stopTimeout()
		remaining = props.timeout ?? 3000
		if (remaining > 0 && props.modelValue) {
			startTime = Date.now()
			timeoutId = setTimeout(() => {
				timeoutId = null
				emit('update:modelValue', false)
				emit('close')
			}, remaining)
		}
	}

	const pause = () => {
		if (!props.pauseOnHover || isPaused || !timeoutId) return
		clearTimeout(timeoutId)
		timeoutId = null
		const elapsed = Date.now() - startTime
		remaining = Math.max(0, remaining - elapsed)
		isPaused = true
	}

	const resume = () => {
		if (!props.pauseOnHover || !isPaused || !props.modelValue) return
		isPaused = false
		if (remaining > 0) {
			startTime = Date.now()
			timeoutId = setTimeout(() => {
				timeoutId = null
				emit('update:modelValue', false)
				emit('close')
			}, remaining)
		}
	}

	watch(() => props.modelValue, (val) => {
		if (val) {
			startTimeout()
		} else {
			stopTimeout()
		}
	}, { immediate: true })

	watch(() => props.timeout, (val) => {
		if (props.modelValue) {
			remaining = val ?? 3000
			startTimeout()
		}
	})

	if (getCurrentScope()) {
		onScopeDispose(() => {
			stopTimeout()
		})
	}

	return {
		startTimeout,
		stopTimeout,
		pause,
		resume
	}
}

