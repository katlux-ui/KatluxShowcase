/**
 * Redaction utilities for Katlux MCP introspection.
 * Ensures secrets, credentials, and data literals are never exposed to AI context.
 */

const NON_SECRET_KEYS = new Set([
	'idkey',
	'foreignkey',
	'sortkey',
	'groupkey',
	'partitionkey',
	'uniquekey',
	'rowkey',
	'cachekey',
	'storagekey'
])

const SENSITIVE_KEY_EXACT = new Set([
	'key',
	'passphrase',
	'secret',
	'token',
	'password',
	'apikey',
	'privatekey',
	'private_key',
	'api_key',
	'secretkey',
	'secret_key',
	'encryptionkey',
	'authtoken',
	'auth_token',
	'clientsecret',
	'client_secret',
	'access_token',
	'accesstoken',
	'refresh_token',
	'refreshtoken'
])

/**
 * Checks whether an object key name represents a secret or credential.
 */
export function isSensitiveKey(key: string): boolean {
	const lower = key.toLowerCase()
	if (NON_SECRET_KEYS.has(lower)) {
		return false
	}
	if (SENSITIVE_KEY_EXACT.has(lower)) {
		return true
	}
	// Also check if ends with sensitive suffix, e.g. apiKey, privateKey, userPassword
	if (
		lower.endsWith('secret') ||
		lower.endsWith('password') ||
		lower.endsWith('passphrase') ||
		lower.endsWith('privatekey') ||
		lower.endsWith('private_key') ||
		lower.endsWith('apikey') ||
		lower.endsWith('api_key')
	) {
		return true
	}
	return false
}

/**
 * Deeply redacts sensitive keys (passphrase, key, secret, token, apiKey, password, etc.)
 * in provider options and configuration objects.
 * Never mutates the input object.
 */
export function redactProviderOptions<T>(obj: T): T {
	if (obj === null || obj === undefined || typeof obj !== 'object') {
		return obj
	}

	if (Array.isArray(obj)) {
		return obj.map((item) => redactProviderOptions(item)) as unknown as T
	}

	const result: Record<string, any> = {}
	for (const [k, v] of Object.entries(obj)) {
		if (isSensitiveKey(k)) {
			result[k] = '<redacted>'
		} else if (v !== null && typeof v === 'object') {
			result[k] = redactProviderOptions(v)
		} else {
			result[k] = v
		}
	}

	return result as T
}

/**
 * Strips comments, string literals, and literal values inside VALUES (...)
 * from a SQL statement, leaving only structure and identifiers.
 */
export function identifiersOnly(sql: string): string {
	if (!sql) return ''

	// 1. Strip block comments (/* ... */)
	let cleaned = sql.replace(/\/\*[\s\S]*?\*\//g, ' ')

	// 2. Strip single line comments (-- ...)
	cleaned = cleaned.replace(/--[^\r\n]*/g, ' ')

	// 3. Strip dollar-quoted strings ($$ ... $$ or $tag$ ... $tag$)
	cleaned = cleaned.replace(/\$([a-zA-Z_0-9]*)\$[\s\S]*?\$\1\$/g, '?')

	// 4. Strip single-quoted string literals ('...' and escaped quotes '')
	cleaned = cleaned.replace(/'(?:''|[^'])*'/g, '?')

	// 5. Replace literals inside VALUES (...) with placeholders: VALUES (?, ?)
	// Matches: VALUES ( 1, 'abc', 3.14, true, null )
	cleaned = cleaned.replace(/\bVALUES\s*\(([^)]+)\)/gi, (_match, group: string) => {
		// Split by comma
		const items = group.split(',')
		const placeholders = items.map(() => '?')
		return `VALUES (${placeholders.join(', ')})`
	})

	// 6. Clean up redundant spaces/newlines
	return cleaned.replace(/[ \t]+/g, ' ').trim()
}

/**
 * Redacts secret literals, credentials, tokens, and passwords inside code comment messages.
 * Preserves normal English prose and code identifiers.
 */
export function redactCommentMessage(message: string): string {
	if (!message) return ''

	let cleaned = message

	// 1. Redact key-value secrets (e.g., apiKey="xyz", secret: 12345, token=abc)
	const keyValueSecretRegex = /\b(api_?key|secret|password|passphrase|auth_?token|access_?token|refresh_?token|private_?key|client_?secret|token|key)\b(\s*[:=]\s*)(['"][^'"]*['"]|[^\s,;)]+)/gi
	cleaned = cleaned.replace(keyValueSecretRegex, (_match, k, sep) => {
		if (isSensitiveKey(k)) {
			return `${k}${sep}<redacted>`
		}
		return _match
	})

	// 2. Bearer tokens: Bearer eyJhbGciOi...
	cleaned = cleaned.replace(/\bBearer\s+[A-Za-z0-9\-_.]+\b/gi, 'Bearer <redacted>')

	// 3. Known token signatures (ghp_..., sk-...)
	cleaned = cleaned.replace(/\b(?:ghp_[a-zA-Z0-9]{10,}|sk-[a-zA-Z0-9_\-]{10,})\b/g, '<redacted>')

	return cleaned
}


