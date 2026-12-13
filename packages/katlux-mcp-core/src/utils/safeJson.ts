/**
 * Bounded JSON parsing utilities that guard against deeply nested or oversized
 * untrusted payloads before invoking V8's recursive JSON.parse().
 */

export const DEFAULT_MAX_JSON_DEPTH = 64
export const DEFAULT_MAX_JSON_BYTES = 512 * 1024

export interface ISafeJsonParseOptions {
	maxDepth?: number
	maxBytes?: number
}

/**
 * Iteratively checks whether a raw JSON string exceeds the maximum allowed
 * object/array nesting depth without using recursion.
 */
export function exceedsJsonDepth(raw: string, maxDepth: number = DEFAULT_MAX_JSON_DEPTH): boolean {
	let depth = 0
	let inString = false
	let escaped = false

	for (let i = 0; i < raw.length; i++) {
		const code = raw.charCodeAt(i)
		if (inString) {
			if (escaped) {
				escaped = false
			} else if (code === 92) {
				// '\\'
				escaped = true
			} else if (code === 34) {
				// '"'
				inString = false
			}
			continue
		}

		if (code === 34) {
			// '"'
			inString = true
		} else if (code === 123 || code === 91) {
			// '{' or '['
			depth++
			if (depth > maxDepth) {
				return true
			}
		} else if (code === 125 || code === 93) {
			// '}' or ']'
			if (depth > 0) depth--
		}
	}

	return false
}

/**
 * Safely parses JSON after enforcing byte-length and nesting-depth bounds so
 * deeply nested hostile JSON cannot trigger an uncaught V8 stack overflow.
 */
export function safeJsonParse<T = unknown>(raw: string, options: ISafeJsonParseOptions = {}): T {
	const maxBytes = options.maxBytes ?? DEFAULT_MAX_JSON_BYTES
	const maxDepth = options.maxDepth ?? DEFAULT_MAX_JSON_DEPTH

	if (raw.length > maxBytes) {
		throw new Error(`JSON payload exceeds maximum allowed size (${maxBytes} bytes).`)
	}
	if (exceedsJsonDepth(raw, maxDepth)) {
		throw new Error(`JSON payload exceeds maximum nesting depth (${maxDepth}).`)
	}

	return JSON.parse(raw) as T
}
