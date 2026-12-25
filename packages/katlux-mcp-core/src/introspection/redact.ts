/**
 * Redaction utilities for MCP introspection.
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
	'storagekey',
	'apiurl'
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
 * Deeply redacts sensitive keys in provider options and configuration objects.
 * Never mutates the input object.
 */
export function redactProviderOptions<T>(obj: T): T {
	if (obj === null || obj === undefined || typeof obj !== 'object') {
		return obj
	}

	if (Array.isArray(obj)) {
		return obj.map((item) => redactProviderOptions(item)) as unknown as T
	}

	const result: Record<string, unknown> = {}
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
 * Replaces PostgreSQL dollar-quoted literals ($tag$...$tag$) with '?' in linear O(N) time
 * so large SQL inputs with many unclosed distinct tags cannot cause quadratic regex scanning.
 */
function stripDollarQuotedLiterals(sql: string): string {
	if (!sql.includes('$')) return sql

	// Single linear pass to index all candidate $tag$ markers by tag name.
	const tagPositions = new Map<string, number[]>()
	const markers: Array<{ start: number; end: number; tag: string }> = []
	const tagRe = /\$([a-zA-Z_0-9]{0,32})\$/g
	let m: RegExpExecArray | null
	while ((m = tagRe.exec(sql)) !== null) {
		const tag = m[1]
		const start = m.index
		const end = start + m[0].length
		const markerIdx = markers.length
		markers.push({ start, end, tag })
		let list = tagPositions.get(tag)
		if (!list) {
			list = []
			tagPositions.set(tag, list)
		}
		list.push(markerIdx)
	}

	if (markers.length < 2) return sql

	const tagCursor = new Map<string, number>()
	const parts: string[] = []
	let writePos = 0
	let i = 0

	while (i < markers.length) {
		const open = markers[i]
		if (open.start < writePos) {
			i++
			continue
		}
		const positions = tagPositions.get(open.tag)
		if (!positions || positions.length < 2) {
			i++
			continue
		}
		let cursor = tagCursor.get(open.tag) ?? 0
		while (cursor < positions.length && positions[cursor] <= i) {
			cursor++
		}
		// Find first closing marker of the same tag that does not overlap the opener
		while (cursor < positions.length && markers[positions[cursor]].start < open.end) {
			cursor++
		}
		tagCursor.set(open.tag, cursor)
		if (cursor >= positions.length) {
			i++
			continue
		}
		const closeIdx = positions[cursor]
		const close = markers[closeIdx]
		parts.push(sql.slice(writePos, open.start), '?')
		writePos = close.end
		tagCursor.set(open.tag, cursor + 1)
		i = closeIdx + 1
	}

	if (writePos === 0) return sql
	parts.push(sql.slice(writePos))
	return parts.join('')
}

/**
 * Strips comments, string literals, and literal values inside VALUES (...)
 * from a SQL statement, leaving only structure and identifiers.
 */
export function identifiersOnly(sql: string): string {
	if (!sql) return ''

	let cleaned = sql.replace(/\/\*[\s\S]*?\*\//g, ' ')
	cleaned = cleaned.replace(/--[^\r\n]*/g, ' ')
	cleaned = stripDollarQuotedLiterals(cleaned)
	cleaned = cleaned.replace(/'(?:''|[^'])*'/g, '?')
	cleaned = cleaned.replace(/\bVALUES\s*\(([^)]+)\)/gi, (_match, group: string) => {
		const items = group.split(',')
		const placeholders = items.map(() => '?')
		return `VALUES (${placeholders.join(', ')})`
	})

	return cleaned.replace(/[ \t]+/g, ' ').trim()
}

const DB_URI_CREDENTIAL_REGEX =
	/(?<![a-z0-9+.-])([a-z][a-z0-9+.-]{0,31}:\/\/[^:@\s'"`/?#]{0,128}:)([^@\s'"`/?#]{1,512})(@[^\s'"`]{1,512})/gi

const URI_SECRET_QUERY_PARAM_REGEX =
	/([?&](?:password|passwd|secret|token|auth_?token|access_?token|api_?key|client_?secret|key)=)([^&\s'"`#]{1,1024})/gi

const BEARER_TOKEN_REGEX = /\b(Bearer)\s+[A-Za-z0-9\-._~+/]{1,2048}={0,8}/gi

const KNOWN_SECRET_TOKEN_REGEX =
	/\b(?:(?:AKIA|ASIA)[0-9A-Z]{16}|(?:gh[pousr]_[A-Za-z0-9_]{10,256}|github_pat_[A-Za-z0-9_]{20,256})|sk-[A-Za-z0-9_-]{16,256}|(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,256}|xox[baprs]-[A-Za-z0-9-]{10,256}|AIza[0-9A-Za-z\-_]{35}|SG\.[A-Za-z0-9_-]{16,128}\.[A-Za-z0-9_-]{16,128}|npm_[A-Za-z0-9]{30,256}|eyJ[A-Za-z0-9\-_]{10,512}\.eyJ[A-Za-z0-9\-_]{10,1024}\.[A-Za-z0-9\-_]{1,512})\b/g

const PRIVATE_KEY_BLOCK_REGEX =
	/-----BEGIN (?:[A-Z0-9 ]{1,32} )?PRIVATE KEY-----(?:(?!-----BEGIN |-----END )[\s\S]){0,16384}-----END (?:[A-Z0-9 ]{1,32} )?PRIVATE KEY-----/g

const CONN_STRING_QUOTED_OR_DELIMITED_REGEX =
	/((?:['"`]|;\s*)\b(?:Password|Pwd|AccountKey|SharedAccessKey|AccessKey|SecretKey)\s*=\s*)([^;\r\n'"`]{1,1024})/gi

const CONN_STRING_UNQUOTED_SEMI_REGEX =
	/((?<![.\w$])\b(?:Password|Pwd|AccountKey|SharedAccessKey|AccessKey|SecretKey)=)([^\s;'"`()\r\n]{1,1024})(?=;)/gi

const KNOWN_WEBHOOK_URL_REGEX =
	/(https?:\/\/(?:hooks\.slack(?:-gov)?\.com\/(?:services|workflows|triggers)\/|(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api(?:\/v\d+)?\/webhooks\/\d+\/|(?:[a-z0-9-]{1,63}\.){0,8}webhook\.office\.com\/webhookb2\/|outlook\.office(?:365)?\.com\/webhook\/|hooks\.zapier\.com\/hooks\/catch\/|maker\.ifttt\.com\/trigger\/[^/\s'"`]{1,128}\/with\/key\/|api\.telegram\.org\/bot))([^\s'"`<>)]{1,512})/gi

const GENERIC_WEBHOOK_URL_REGEX =
	/(https?:\/\/[^\s'"`<>)]{1,512}\/(?:api\/)?(?:webhooks?|hooks)\/)([A-Za-z0-9._-]{16,512}(?:\/[^\s'"`<>)]{0,512})?)/gi

function redactConnectionStrings(input: string): string {
	const skipDynamicOrRedacted = (fullMatch: string, prefix: string, val: string): string => {
		const trimmed = val.trim()
		if (/^\$\{[^}]+\}$/.test(trimmed) || val.includes('<redacted>')) {
			return fullMatch
		}
		return `${prefix}<redacted>`
	}
	return input
		.replace(CONN_STRING_QUOTED_OR_DELIMITED_REGEX, skipDynamicOrRedacted)
		.replace(CONN_STRING_UNQUOTED_SEMI_REGEX, skipDynamicOrRedacted)
}

function redactWebhookUrls(input: string): string {
	if (!input.includes('://')) return input
	const replaceWebhookSecret = (fullMatch: string, prefix: string, secretPart: string): string => {
		if (secretPart.includes('${') || secretPart.includes('<redacted>')) {
			return fullMatch
		}
		return `${prefix}<redacted>`
	}
	return input
		.replace(KNOWN_WEBHOOK_URL_REGEX, replaceWebhookSecret)
		.replace(GENERIC_WEBHOOK_URL_REGEX, replaceWebhookSecret)
}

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
 */
export function redactCommentMessage(message: string): string {
	if (!message) return ''

	let cleaned = message

	const keyValueSecretRegex =
		/\b([a-zA-Z0-9_]{0,64}(?:api_?key|secret|password|passphrase|auth_?token|access_?token|refresh_?token|private_?key|client_?secret|token|key))\b(\s*[:=]\s*)('(?:\\.|[^'\\\r\n])*'|"(?:\\.|[^"\\\r\n])*"|`(?:\\.|[^`\\\r\n])*`|[^\s,;)]{1,1024})/gi
	cleaned = cleaned.replace(keyValueSecretRegex, (_match, k, sep) => {
		if (isSensitiveKey(k)) {
			return `${k}${sep}<redacted>`
		}
		return _match
	})

	if (cleaned.includes('://')) {
		cleaned = cleaned.replace(DB_URI_CREDENTIAL_REGEX, (fullMatch, prefix: string, pass: string, suffix: string) => {
			if (/^\$\{[^}]+\}$/.test(pass)) {
				return fullMatch
			}
			return `${prefix}<redacted>${suffix}`
		})
	}
	if (cleaned.includes('=') && (cleaned.includes('?') || cleaned.includes('&'))) {
		cleaned = cleaned.replace(URI_SECRET_QUERY_PARAM_REGEX, (fullMatch, prefix: string, val: string) => {
			if (/^\$\{[^}]+\}$/.test(val) || val.includes('<redacted>')) {
				return fullMatch
			}
			return `${prefix}<redacted>`
		})
	}
	if (cleaned.includes('=')) {
		cleaned = redactConnectionStrings(cleaned)
	}
	cleaned = redactWebhookUrls(cleaned)
	cleaned = cleaned.replace(BEARER_TOKEN_REGEX, '$1 <redacted>')
	cleaned = cleaned.replace(KNOWN_SECRET_TOKEN_REGEX, '<redacted>')

	return cleaned
}

/**
 * Comprehensively redacts secrets, credentials, connection URIs, connection strings,
 * webhook URLs, Bearer tokens, private key blocks, and high-entropy API keys from source code snippets
 * while preserving exact line count so line numbers remain accurate.
 */
export function redactSourceSecrets(source: string): string {
	if (!source) return ''

	let safe = source.includes('PRIVATE KEY-----')
		? source.replace(PRIVATE_KEY_BLOCK_REGEX, (match) => {
				if (!match.includes('\n')) {
					return '<redacted>'
				}
				return match
					.split('\n')
					.map(() => '<redacted>')
					.join('\n')
			})
		: source

	if (safe.includes('://')) {
		safe = safe.replace(DB_URI_CREDENTIAL_REGEX, (fullMatch, prefix: string, pass: string, suffix: string) => {
			if (/^\$\{[^}]+\}$/.test(pass)) {
				return fullMatch
			}
			return `${prefix}<redacted>${suffix}`
		})
	}

	if (safe.includes('=') && (safe.includes('?') || safe.includes('&'))) {
		safe = safe.replace(URI_SECRET_QUERY_PARAM_REGEX, (fullMatch, prefix: string, val: string) => {
			if (/^\$\{[^}]+\}$/.test(val) || val.includes('<redacted>')) {
				return fullMatch
			}
			return `${prefix}<redacted>`
		})
	}

	if (safe.includes('=')) {
		safe = redactConnectionStrings(safe)
	}
	safe = redactWebhookUrls(safe)
	safe = safe.replace(BEARER_TOKEN_REGEX, '$1 <redacted>')
	safe = safe.replace(KNOWN_SECRET_TOKEN_REGEX, '<redacted>')

	safe = safe.replace(
		/(^|[^:@\w-])(['"`]?)([a-zA-Z0-9_][a-zA-Z0-9_-]{0,63}(?:key|secret|password|passwd|passphrase|token|credential|authorization|auth_?header|dsn|connection_?string|directurl|shadowdatabaseurl|webhook|url)|(?:key|secret|password|passwd|passphrase|token|credential|authorization|auth_?header|dsn|connection_?string|directurl|shadowdatabaseurl|webhook|url)|[a-zA-Z0-9_][a-zA-Z0-9_-]{0,63}_(?:url|uri))\2(\s*[:=]\s*)(['"`])((?:\\.|(?!\5)[^\\\r\n])+)\5/gi,
		(fullMatch, lead: string, keyQuote: string, rawKey: string, sep: string, valQuote: string, value: string) => {
			if (NON_SECRET_KEYS.has(rawKey.toLowerCase())) {
				return fullMatch
			}
			if (value.includes('<redacted>') || /^\$\{[^}]+\}$/.test(value) || /^env\s*\(/i.test(value)) {
				return fullMatch
			}
			return `${lead}${keyQuote}${rawKey}${keyQuote}${sep}${valQuote}<redacted>${valQuote}`
		}
	)

	safe = safe.replace(/(['"`])([A-Za-z0-9+/=_-]{32,2048})\1/g, (fullMatch, quote: string, token: string) => {
		if (isLikelyHighEntropyApiKey(token)) {
			return `${quote}<redacted>${quote}`
		}
		return fullMatch
	})

	return safe
}

