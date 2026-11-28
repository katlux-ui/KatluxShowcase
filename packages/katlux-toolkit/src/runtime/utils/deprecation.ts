const warnedDeprecations = new Set<string>()

function isProductionEnv(): boolean {
	return typeof process !== 'undefined' && process.env?.NODE_ENV === 'production'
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

