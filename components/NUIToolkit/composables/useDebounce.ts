
// composables/useDebounce.ts

/**
 * Creates a debounced version of a function.
 * @param callback The function to debounce.
 * @param delay The delay in milliseconds.
 * @returns A debounced function that calls the original callback after the delay.
 */
export const useDebounce = <T extends (...args: any[]) => any>(
  callback: T, 
  delay: number
): ((...args: Parameters<T>) => void) => {

  // We use NodeJS.Timeout here, but window.setTimeout in the browser actually returns a number.
  // Using ReturnType<typeof setTimeout> is generally safer for universal (SSR) environments.
  let timeoutId: ReturnType<typeof setTimeout> | null = null

  // Return the debounced function, ensuring it accepts the same arguments as the original callback
  return function (this: ThisParameterType<T>, ...args: Parameters<T>) {
    
    // 1. Clear any existing timeout
    if (timeoutId !== null) {
      clearTimeout(timeoutId)
    }

    // 2. Set a new timeout
    timeoutId = setTimeout(() => {
      // 3. Execute the original callback, preserving the 'this' context
      callback.apply(this, args)
    }, delay)
  }
}