const warnedDeprecations = new Set<string>()

function isProductionEnv(): boolean {
	if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'production') {
		return true
	}
	const meta = import.meta as ImportMeta & {
		dev?: boolean
		env?: { PROD?: boolean; MODE?: string; NODE_ENV?: string }
	}
	if (meta.dev === false) {
		return true
	}
	if (meta.env?.PROD === true || meta.env?.MODE === 'production' || meta.env?.NODE_ENV === 'production') {
		return true
	}
	return false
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

