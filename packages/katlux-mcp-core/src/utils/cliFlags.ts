/**
 * Shared CLI boolean flag and environment variable parsing utilities.
 */

/**
 * Parses an opt-in boolean environment variable (`1`, `true`, `yes` -> `true`; otherwise `false`).
 */
export function resolveBooleanEnvFlag(rawValue: string | undefined): boolean {
	if (!rawValue) return false
	const normalized = rawValue.trim().toLowerCase()
	return normalized === '1' || normalized === 'true' || normalized === 'yes'
}

/**
 * Parses `--<flagName>` / `--<flagName>=<bool>` from CLI arguments (stopping at `--`).
 * Returns `undefined` when the flag is not explicitly provided.
 */
export function parseBooleanCliFlag(argv: readonly string[], flagName: string): boolean | undefined {
	const longFlag = `--${flagName}`
	const prefix = `${longFlag}=`
	let result: boolean | undefined
	for (const arg of argv) {
		if (arg === '--') break
		if (arg === longFlag) {
			result = true
		} else if (arg.startsWith(prefix)) {
			result = resolveBooleanEnvFlag(arg.slice(prefix.length))
		}
	}
	return result
}
