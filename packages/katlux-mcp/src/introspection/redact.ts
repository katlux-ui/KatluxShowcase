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

const DB_URI_CREDENTIAL_REGEX =
	/((?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|rediss?|amqps?|cockroachdb|mssql|sqlserver):\/\/[^:@\s'"`/?#]*:)([^@\s'"`/?#]+)(@[^\s'"`]+)/gi

const BEARER_TOKEN_REGEX = /\b(Bearer)\s+[A-Za-z0-9\-._~+/]+=*/gi

const KNOWN_SECRET_TOKEN_REGEX =
	/\b(?:(?:AKIA|ASIA)[0-9A-Z]{16}|(?:gh[pousr]_[A-Za-z0-9_]{10,}|github_pat_[A-Za-z0-9_]{20,})|sk-[A-Za-z0-9_\-]{16,}|(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}|xox[baprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z\-_]{35}|SG\.[A-Za-z0-9_\-]{16,}\.[A-Za-z0-9_\-]{16,}|npm_[A-Za-z0-9]{30,}|eyJ[A-Za-z0-9\-_]{10,}\.eyJ[A-Za-z0-9\-_]{10,}\.[A-Za-z0-9\-_]+)\b/g

const PRIVATE_KEY_BLOCK_REGEX =
	/-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----(?:(?!-----BEGIN |-----END )[\s\S])*-----END (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/g

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function shannonEntropy(str: string): number {
	const counts = new Map<string, number>()
	for (const ch of str) {
		counts.set(ch, (counts.get(ch) || 0) + 1)
	}
	let entropy = 0
	const len = str.length
	for (const count of counts.values()) {
		const p = count / len
		entropy -= p * Math.log2(p)
	}
	return entropy
}

function isLikelyHighEntropyApiKey(token: string): boolean {
	if (token.length < 32 || UUID_REGEX.test(token)) {
		return false
	}
	if (/^[0-9a-f]+$/i.test(token)) {
		return /[0-9]/.test(token) && /[a-f]/i.test(token) && shannonEntropy(token) >= 3.5
	}
	const hasUpper = /[A-Z]/.test(token)
	const hasLower = /[a-z]/.test(token)
	const digitCount = (token.match(/[0-9]/g) || []).length
	return hasUpper && hasLower && digitCount >= 3 && shannonEntropy(token) >= 3.8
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

	// 2. Database connection URIs (postgres://, mongodb://, redis://, etc.)
	cleaned = cleaned.replace(DB_URI_CREDENTIAL_REGEX, '$1<redacted>$3')

	// 3. Bearer tokens: Bearer eyJhbGciOi...
	cleaned = cleaned.replace(BEARER_TOKEN_REGEX, '$1 <redacted>')

	// 4. Known token signatures (ghp_..., sk-..., AKIA..., JWT, etc.)
	cleaned = cleaned.replace(KNOWN_SECRET_TOKEN_REGEX, '<redacted>')

	return cleaned
}

/**
 * Comprehensively redacts secrets, credentials, connection URIs, Bearer tokens,
 * private key blocks, and high-entropy API keys from source code snippets while
 * preserving exact line count so line numbers remain accurate.
 */
export function redactSourceSecrets(source: string): string {
	if (!source) return ''

	// 1. Private key blocks (single-line or multi-line; preserve newline count for line numbers)
	let safe = source.replace(PRIVATE_KEY_BLOCK_REGEX, (match) => {
		if (!match.includes('\n')) {
			return '<redacted>'
		}
		return match
			.split('\n')
			.map(() => '<redacted>')
			.join('\n')
	})

	// 2. Database / broker connection URIs with embedded passwords
	safe = safe.replace(DB_URI_CREDENTIAL_REGEX, (fullMatch, prefix: string, pass: string, suffix: string) => {
		if (/^\$\{[^}]+\}$/.test(pass)) {
			return fullMatch
		}
		return `${prefix}<redacted>${suffix}`
	})

	// 3. HTTP Authorization Bearer tokens
	safe = safe.replace(BEARER_TOKEN_REGEX, '$1 <redacted>')

	// 4. Known API key / token signatures (AWS, GitHub, Stripe/OpenAI, Slack, Google, JWT, etc.)
	safe = safe.replace(KNOWN_SECRET_TOKEN_REGEX, '<redacted>')

	// 5. Quoted key-value secret assignments (including quoted header keys like 'x-api-key': '...')
	safe = safe.replace(
		/(^|[^:@\w])(['"`]?)([a-zA-Z0-9_-]*(?:key|secret|password|passwd|passphrase|token|credential|authorization|auth_?header|dsn|connection_?string))\2(\s*[:=]\s*)(['"`])([^'"`]+)\5/gi,
		(fullMatch, lead: string, keyQuote: string, rawKey: string, sep: string, valQuote: string, value: string) => {
			if (NON_SECRET_KEYS.has(rawKey.toLowerCase())) {
				return fullMatch
			}
			if (value.includes('<redacted>') || /^\$\{[^}]+\}$/.test(value)) {
				return fullMatch
			}
			return `${lead}${keyQuote}${rawKey}${keyQuote}${sep}${valQuote}<redacted>${valQuote}`
		}
	)

	// 6. Generic high-entropy quoted API key literals (even under neutral variable names)
	safe = safe.replace(/(['"`])([A-Za-z0-9+/=_-]{32,})\1/g, (fullMatch, quote: string, token: string) => {
		if (isLikelyHighEntropyApiKey(token)) {
			return `${quote}<redacted>${quote}`
		}
		return fullMatch
	})

	return safe
}


