import { getCurrentInstance } from 'vue'

const warnedDeprecations = new Set<string>()

function isProductionEnv(): boolean {
	return typeof process !== 'undefined' && process.env?.NODE_ENV === 'production'
}

function toCamelCase(eventName: string): string {
	return eventName.replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase())
}

function capitalize(str: string): string {
	return str ? str.charAt(0).toUpperCase() + str.slice(1) : ''
}

function hasLegacyListener(vnodeProps: Record<string, any> | null | undefined, eventName: string): boolean {
	if (!vnodeProps) return false
	const exactKey = `on${capitalize(eventName)}`
	const camelKey = `on${capitalize(toCamelCase(eventName))}`
	return typeof vnodeProps[exactKey] === 'function' || typeof vnodeProps[camelKey] === 'function'
}

/**
 * Logs a one-time deprecation warning in non-production environments.
 */
export function warnDeprecatedOnce(key: string, message: string): void {
	if (isProductionEnv() || warnedDeprecations.has(key)) {
		return
	}
	warnedDeprecations.add(key)
	console.warn(`[Katlux Toolkit]: ${message}`)
}

/**
 * Clears recorded deprecation warnings (for deterministic unit testing).
 */
export function clearDeprecationWarnings(): void {
	warnedDeprecations.clear()
}

/**
 * Creates an event emitter bound to the current setup() component instance
 * that emits both canonical events and backward-compatible legacy aliases,
 * logging a dev-mode deprecation warning when legacy listeners are used.
 */
export function createLegacyEventEmitter<TEmit extends (...args: any[]) => void>(
	componentName: string,
	emit?: TEmit
) {
	const instance = getCurrentInstance()

	return (canonicalEvent: string, legacyEvents: string[], payload: any): void => {
		if (!emit) return
		emit(canonicalEvent, payload)

		const vnodeProps = instance?.vnode?.props
		for (const legacyEvent of legacyEvents) {
			if (!instance || hasLegacyListener(vnodeProps, legacyEvent)) {
				warnDeprecatedOnce(
					`${componentName}:${legacyEvent}`,
					`<${componentName}> event "@${legacyEvent}" is deprecated and will be removed in a future release. Use "@${canonicalEvent}" instead.`
				)
			}
			emit(legacyEvent, payload)
		}
	}
}

