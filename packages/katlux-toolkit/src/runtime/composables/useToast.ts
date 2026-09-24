import { ref, type Ref } from 'vue'
import type { KToastType, KToastPosition } from '../components/KToast/KToast.logic'

export type { KToastType, KToastPosition }

export interface KToastOptions {
	id?: string | number
	text?: string
	title?: string
	type?: KToastType
	duration?: number // Auto-dismiss delay in ms. Default: 3000. Set to 0 to disable.
	timeout?: number // Alias for duration
	position?: KToastPosition // Default: 'top-right'
	pauseOnHover?: boolean // Default: true
	closeable?: boolean // Default: true
	onClose?: () => void
}

export interface KToastItem {
	id: string | number
	text: string
	title?: string
	type: KToastType
	duration: number
	position: KToastPosition
	pauseOnHover: boolean
	closeable: boolean
	createdAt: number
	remaining: number
	startedAt: number
	timerId: any
	paused: boolean
	onClose?: () => void
}

// Global singleton reactive queue across the client session
const toastQueue: Ref<KToastItem[]> = ref([])
const isQueuePaused: Ref<boolean> = ref(false)
let idCounter = 0

export function useToast() {
	const isClient = typeof window !== 'undefined' && !(import.meta as any)?.server

	const dismiss = (id: string | number) => {
		if (!isClient) return
		const index = toastQueue.value.findIndex(item => item.id === id)
		if (index !== -1) {
			const item = toastQueue.value[index]
			if (item.timerId) {
				clearTimeout(item.timerId)
				item.timerId = null
			}
			if (typeof item.onClose === 'function') {
				try {
					item.onClose()
				} catch (e) {
					console.error('[Katlux Toast] Error in onClose callback:', e)
				}
			}
			toastQueue.value.splice(index, 1)
		}
	}

	const clear = (position?: KToastPosition) => {
		if (!isClient) return
		if (position) {
			const itemsToRemove = toastQueue.value.filter(item => item.position === position)
			itemsToRemove.forEach(item => dismiss(item.id))
		} else {
			toastQueue.value.forEach(item => {
				if (item.timerId) clearTimeout(item.timerId)
				if (typeof item.onClose === 'function') {
					try {
						item.onClose()
					} catch (e) {
						console.error('[Katlux Toast] Error in onClose callback:', e)
					}
				}
			})
			toastQueue.value = []
		}
		isQueuePaused.value = false
	}

	const pauseAll = (position?: KToastPosition) => {
		if (!isClient) return
		isQueuePaused.value = true
		const items = position
			? toastQueue.value.filter(item => item.position === position)
			: toastQueue.value

		items.forEach(item => {
			if (!item.pauseOnHover || item.paused || item.duration <= 0) return
			if (item.timerId) {
				clearTimeout(item.timerId)
				item.timerId = null
			}
			const elapsed = Date.now() - item.startedAt
			item.remaining = Math.max(0, item.remaining - elapsed)
			item.paused = true
		})
	}

	const resumeAll = (position?: KToastPosition) => {
		if (!isClient) return
		isQueuePaused.value = false
		const items = position
			? toastQueue.value.filter(item => item.position === position)
			: toastQueue.value

		items.forEach(item => {
			if (!item.pauseOnHover || !item.paused || item.duration <= 0) return
			item.paused = false
			if (item.remaining > 0) {
				item.startedAt = Date.now()
				item.timerId = setTimeout(() => {
					dismiss(item.id)
				}, item.remaining)
			} else {
				dismiss(item.id)
			}
		})
	}

	// Pauses the entire queue (or filtered by position if passed) when any toast is hovered
	const pause = (_id?: string | number, position?: KToastPosition) => {
		pauseAll(position)
	}

	// Resumes the entire queue (or filtered by position if passed) when mouse leaves
	const resume = (_id?: string | number, position?: KToastPosition) => {
		resumeAll(position)
	}

	const show = (messageOrOptions: string | KToastOptions, opts?: Partial<KToastOptions>): string | number => {
		if (!isClient) return 0
		let options: KToastOptions = {}
		if (typeof messageOrOptions === 'string') {
			options = { text: messageOrOptions, ...opts }
		} else {
			options = { ...messageOrOptions, ...opts }
		}

		const id = options.id ?? `katlux-toast-${Date.now()}-${++idCounter}`
		const duration = options.duration ?? options.timeout ?? 3000
		const position: KToastPosition = options.position ?? 'top-right'
		const pauseOnHover = options.pauseOnHover ?? true
		const closeable = options.closeable ?? true
		const type: KToastType = options.type ?? 'info'
		const text = options.text ?? ''
		const title = options.title

		// Existing toast with the same ID gets dismissed first
		dismiss(id)

		const item: KToastItem = {
			id,
			text,
			title,
			type,
			duration,
			position,
			pauseOnHover,
			closeable,
			createdAt: Date.now(),
			remaining: duration,
			startedAt: Date.now(),
			timerId: null,
			paused: isQueuePaused.value,
			onClose: options.onClose
		}

		// Only arm timer if the client is not currently hovered/paused
		if (isClient && duration > 0 && !isQueuePaused.value) {
			item.timerId = setTimeout(() => {
				dismiss(item.id)
			}, duration)
		}

		toastQueue.value.push(item)

		return id
	}

	const success = (message: string, options?: Partial<KToastOptions>) => {
		return show(message, { ...options, type: 'success' })
	}

	const error = (message: string, options?: Partial<KToastOptions>) => {
		return show(message, { ...options, type: 'error' })
	}

	const danger = (message: string, options?: Partial<KToastOptions>) => {
		return show(message, { ...options, type: 'danger' })
	}

	const warning = (message: string, options?: Partial<KToastOptions>) => {
		return show(message, { ...options, type: 'warning' })
	}

	const info = (message: string, options?: Partial<KToastOptions>) => {
		return show(message, { ...options, type: 'info' })
	}

	const primary = (message: string, options?: Partial<KToastOptions>) => {
		return show(message, { ...options, type: 'primary' })
	}

	const defaultToast = (message: string, options?: Partial<KToastOptions>) => {
		return show(message, { ...options, type: 'default' })
	}

	return {
		toasts: toastQueue,
		isQueuePaused,
		show,
		success,
		error,
		danger,
		warning,
		info,
		primary,
		default: defaultToast,
		dismiss,
		clear,
		pause,
		resume,
		pauseAll,
		resumeAll
	}
}
