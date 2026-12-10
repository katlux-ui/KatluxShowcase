export interface IDebouncedFunction<T extends (...args: never[]) => unknown> {
	(...args: Parameters<T>): void
	cancel: () => void
}

export const useDebounce = <T extends (...args: never[]) => unknown>(
	callback: T, 
	delay: number
): IDebouncedFunction<T> => {
	let timeoutId: ReturnType<typeof setTimeout> | null = null

	const debounced = function (this: ThisParameterType<T>, ...args: Parameters<T>) {
		if (timeoutId !== null) {
			clearTimeout(timeoutId)
		}

		timeoutId = setTimeout(() => {
			timeoutId = null
			callback.apply(this, args)
		}, delay)
	} as IDebouncedFunction<T>

	debounced.cancel = () => {
		if (timeoutId !== null) {
			clearTimeout(timeoutId)
			timeoutId = null
		}
	}

	return debounced
}

export const debounce = useDebounce
