/**
 * Universal debounce utility
 */
export const useDebounce = <T extends (...args: any[]) => any>(
	callback: T, 
	delay: number
): ((...args: Parameters<T>) => void) => {
	let timeoutId: ReturnType<typeof setTimeout> | null = null

	return function (this: ThisParameterType<T>, ...args: Parameters<T>) {
		if (timeoutId !== null) {
			clearTimeout(timeoutId)
		}

		timeoutId = setTimeout(() => {
			callback.apply(this, args)
		}, delay)
	}
}

export const debounce = useDebounce
