export const SENSITIVE_HEADER_KEYS = ['authorization', 'cookie', 'set-cookie', 'x-csrf-token']

/**
 * Generates a unique queue operation ID.
 */
export function generateQueueId(): string {
	if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
		return crypto.randomUUID()
	}
	if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
		const bytes = new Uint8Array(8)
		crypto.getRandomValues(bytes)
		return Date.now().toString(36) + Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
	}
	return Date.now().toString(36) + Math.random().toString(36).slice(2)
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
	if (typeof Buffer !== 'undefined') {
		return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64')
	}
	let binary = ''
	const chunkSize = 8192
	for (let i = 0; i < bytes.byteLength; i += chunkSize) {
		const chunk = bytes.subarray(i, i + chunkSize)
		binary += String.fromCharCode.apply(null, chunk as any)
	}
	return btoa(binary)
}

function base64ToUint8Array(base64: string): Uint8Array {
	if (typeof base64 !== 'string') {
		throw new Error('[RequestQueue] Corrupted serialized binary payload: expected base64 string.')
	}
	if (typeof Buffer !== 'undefined') {
		const buf = Buffer.from(base64, 'base64')
		return new Uint8Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
	}
	const binary = atob(base64)
	const bytes = new Uint8Array(binary.length)
	for (let i = 0; i < binary.length; i++) {
		bytes[i] = binary.charCodeAt(i)
	}
	return bytes
}

async function readBlobAsUint8Array(blob: Blob): Promise<Uint8Array> {
	if (typeof blob.arrayBuffer === 'function') {
		const buffer = await blob.arrayBuffer()
		return new Uint8Array(buffer)
	}
	if (typeof FileReader !== 'undefined') {
		return new Promise<Uint8Array>((resolve, reject) => {
			const reader = new FileReader()
			reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer))
			reader.onerror = () => reject(reader.error)
			reader.readAsArrayBuffer(blob)
		})
	}
	throw new Error('[RequestQueue] Blob binary extraction is not supported in this environment')
}

function serializeQueryParamValue(value: unknown): string | undefined {
	if (value === undefined || value === null) return undefined
	if (value instanceof Date) {
		return Number.isNaN(value.getTime()) ? undefined : value.toISOString()
	}
	return String(value)
}

/**
 * Canonical URL resolver appending query parameters consistently across RequestProvider and RequestQueue.
 */
export function resolveFullRequestUrl(url: string, query?: any): string {
	if (!query) return url
	if (typeof query === 'string') {
		const separator = url.includes('?') ? '&' : '?'
		return `${url}${separator}${query}`
	}
	if (typeof query === 'object') {
		const searchParams = new URLSearchParams()
		for (const [k, v] of Object.entries(query)) {
			if (v !== undefined && v !== null) {
				if (Array.isArray(v)) {
					for (const item of v) {
						const serialized = serializeQueryParamValue(item)
						if (serialized !== undefined) {
							searchParams.append(k, serialized)
						}
					}
				} else {
					const serialized = serializeQueryParamValue(v)
					if (serialized !== undefined) {
						searchParams.append(k, serialized)
					}
				}
			}
		}
		const qStr = searchParams.toString()
		if (qStr) {
			const separator = url.includes('?') ? '&' : '?'
			return `${url}${separator}${qStr}`
		}
	}
	return url
}

async function serializeBinaryOrFormFieldValue(val: any): Promise<any> {
	if (typeof File !== 'undefined' && (val instanceof File || Object.prototype.toString.call(val) === '[object File]')) {
		const bytes = await readBlobAsUint8Array(val)
		return {
			__katlux_type: 'File',
			name: val.name,
			type: val.type || 'application/octet-stream',
			lastModified: val.lastModified,
			data: uint8ArrayToBase64(bytes)
		}
	}
	if (typeof Blob !== 'undefined' && (val instanceof Blob || Object.prototype.toString.call(val) === '[object Blob]')) {
		const bytes = await readBlobAsUint8Array(val)
		return {
			__katlux_type: 'Blob',
			type: val.type || 'application/octet-stream',
			data: uint8ArrayToBase64(bytes)
		}
	}
	return typeof val === 'string' ? val : String(val)
}

/**
 * Adapts binary and multipart payloads into JSON-serializable structures for offline storage.
 */
export async function serializeQueueBody(body: any): Promise<any> {
	if (body === undefined || body === null) return body

	const isFormData = typeof FormData !== 'undefined' && (
		body instanceof FormData ||
		Object.prototype.toString.call(body) === '[object FormData]'
	)
	if (isFormData) {
		const entries: Array<[string, any]> = []
		if (typeof (body as any).entries === 'function') {
			for (const [key, val] of (body as any).entries()) {
				entries.push([key, await serializeBinaryOrFormFieldValue(val)])
			}
		} else if (typeof (body as any).forEach === 'function') {
			const raw: Array<[string, any]> = []
			;(body as any).forEach((val: any, key: string) => { raw.push([key, val]) })
			for (const [key, val] of raw) {
				entries.push([key, await serializeBinaryOrFormFieldValue(val)])
			}
		}
		return { __katlux_type: 'FormData', entries }
	}

	const isFile = typeof File !== 'undefined' && (
		body instanceof File ||
		Object.prototype.toString.call(body) === '[object File]'
	)
	if (isFile) {
		return serializeBinaryOrFormFieldValue(body)
	}

	const isBlob = typeof Blob !== 'undefined' && (
		body instanceof Blob ||
		Object.prototype.toString.call(body) === '[object Blob]'
	)
	if (isBlob) {
		return serializeBinaryOrFormFieldValue(body)
	}

	const isArrayBuffer = typeof ArrayBuffer !== 'undefined' && (
		body instanceof ArrayBuffer ||
		Object.prototype.toString.call(body) === '[object ArrayBuffer]'
	)
	if (isArrayBuffer) {
		return { __katlux_type: 'ArrayBuffer', data: uint8ArrayToBase64(new Uint8Array(body)) }
	}

	if (typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView(body)) {
		const view = body as ArrayBufferView
		return {
			__katlux_type: 'Uint8Array',
			data: uint8ArrayToBase64(new Uint8Array(view.buffer, view.byteOffset, view.byteLength))
		}
	}

	const isURLSearchParams = typeof URLSearchParams !== 'undefined' && (
		body instanceof URLSearchParams ||
		Object.prototype.toString.call(body) === '[object URLSearchParams]'
	)
	if (isURLSearchParams) {
		return { __katlux_type: 'URLSearchParams', data: body.toString() }
	}

	return body
}

/**
 * Reconstitutes serialized offline payloads back into live `FormData`, `Blob`, `File`, or typed arrays.
 */
export function reconstituteQueueBody(body: any): any {
	if (!body || typeof body !== 'object') return body

	if (body.__katlux_type === 'FormData' && Array.isArray(body.entries)) {
		if (typeof FormData === 'undefined') return body
		const fd = new FormData()
		for (const [key, val] of body.entries) {
			if (val && typeof val === 'object' && val.__katlux_type === 'File') {
				const u8 = base64ToUint8Array(val.data)
				if (typeof File !== 'undefined') {
					fd.append(key, new File([u8 as any], val.name, {
						type: val.type || 'application/octet-stream',
						lastModified: val.lastModified
					}), val.name)
				} else if (typeof Blob !== 'undefined') {
					fd.append(key, new Blob([u8 as any], { type: val.type || 'application/octet-stream' }), val.name)
				}
			} else if (val && typeof val === 'object' && val.__katlux_type === 'Blob') {
				if (typeof Blob !== 'undefined') {
					fd.append(key, new Blob([base64ToUint8Array(val.data) as any], { type: val.type || 'application/octet-stream' }))
				}
			} else {
				fd.append(key, val)
			}
		}
		return fd
	}

	if (body.__katlux_type === 'File') {
		const u8 = base64ToUint8Array(body.data)
		if (typeof File !== 'undefined') {
			return new File([u8 as any], body.name, {
				type: body.type || 'application/octet-stream',
				lastModified: body.lastModified
			})
		}
		return typeof Blob !== 'undefined' ? new Blob([u8 as any], { type: body.type || 'application/octet-stream' }) : u8
	}

	if (body.__katlux_type === 'Blob') {
		const u8 = base64ToUint8Array(body.data)
		return typeof Blob !== 'undefined' ? new Blob([u8 as any], { type: body.type || 'application/octet-stream' }) : u8
	}

	if (body.__katlux_type === 'ArrayBuffer') {
		const u8 = base64ToUint8Array(body.data)
		return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength)
	}

	if (body.__katlux_type === 'Uint8Array') {
		return base64ToUint8Array(body.data)
	}

	if (body.__katlux_type === 'URLSearchParams') {
		return typeof URLSearchParams !== 'undefined' ? new URLSearchParams(body.data) : body.data
	}

	return body
}

/**
 * Extracts normalized headers into a plain string map, optionally stripping sensitive credentials.
 */
export function normalizeHeadersRecord(headers: any, stripSensitive: boolean = false): Record<string, string> {
	const result: Record<string, string> = {}
	if (!headers) return result
	const sensitiveSet = stripSensitive ? new Set(SENSITIVE_HEADER_KEYS.map(k => k.toLowerCase())) : null
	const setEntry = (key: any, value: any) => {
		const k = String(key)
		if (!sensitiveSet || !sensitiveSet.has(k.toLowerCase())) {
			result[k] = String(value)
		}
	}
	if (typeof headers.forEach === 'function') {
		headers.forEach((value: any, key: any) => setEntry(key, value))
	} else if (Array.isArray(headers)) {
		for (const [key, value] of headers) setEntry(key, value)
	} else if (typeof headers === 'object') {
		for (const [key, value] of Object.entries(headers)) {
			const k = String(key)
			if (!sensitiveSet || !sensitiveSet.has(k.toLowerCase())) {
				result[k] = value as string
			}
		}
	}
	return result
}

const LEGACY_SECRET_KEYS = [
	'encryption',
	'key',
	'keys',
	'privateKey',
	'recipientPrivateKey',
	'hmacKey'
] as const

function migrateNonSecretEncryptionMetadata(target: Record<string, any>, enc: any): void {
	if (!enc || typeof enc !== 'object') return
	if (!target.kid && (enc.kid || enc.keyId || enc.activeKid)) {
		target.kid = enc.kid || enc.keyId || enc.activeKid
	}
	if (target.bindRequestContextAad === undefined && enc.bindRequestContextAad !== undefined) {
		target.bindRequestContextAad = enc.bindRequestContextAad
	}
	if (target.aad === undefined) {
		if (typeof enc.aad === 'string') {
			target.aad = enc.aad
		} else if (typeof enc.baseAad === 'string') {
			target.aad = enc.baseAad
		}
	}
	if (target.algorithm === undefined && enc.algorithm) {
		target.algorithm = enc.algorithm
	}
}

function stripLegacyBinaryWrapperSecrets(wrapper: Record<string, any>): boolean {
	let modified = false
	if ('encryption' in wrapper) {
		migrateNonSecretEncryptionMetadata(wrapper, wrapper.encryption)
		delete wrapper.encryption
		modified = true
	}
	for (const secretKey of LEGACY_SECRET_KEYS) {
		if (secretKey !== 'encryption' && secretKey in wrapper) {
			Reflect.deleteProperty(wrapper, secretKey)
			modified = true
		}
	}
	return modified
}

/**
 * Scrubs legacy persisted queue/dead-letter records that may contain plaintext encryption
 * configs or key material, preserving safe non-secret metadata (`kid`, `aad`, `algorithm`,
 * `bindRequestContextAad`) on encrypted binary wrappers.
 */
export function sanitizeLegacyQueueRecord<T extends { options?: any }>(record: T): { record: T; modified: boolean } {
	if (!record || typeof record !== 'object' || !record.options || typeof record.options !== 'object') {
		return { record, modified: false }
	}

	const options = record.options
	const hasLegacyOptionSecret = LEGACY_SECRET_KEYS.some(secretKey => secretKey in options)
	const body = options.body
	const isEncryptedBinaryWrapper = Boolean(body && typeof body === 'object' && body.__katlux_encrypted_binary_payload)
	const hasLegacyBodySecret = isEncryptedBinaryWrapper && LEGACY_SECRET_KEYS.some(secretKey => secretKey in body)

	if (!hasLegacyOptionSecret && !hasLegacyBodySecret) {
		return { record, modified: false }
	}

	const nextOptions: Record<string, any> = { ...options }
	let nextBody = body

	if (isEncryptedBinaryWrapper) {
		nextBody = { ...body }
		if ('encryption' in nextOptions) {
			migrateNonSecretEncryptionMetadata(nextBody, nextOptions.encryption)
		}
		stripLegacyBinaryWrapperSecrets(nextBody)
		nextOptions.body = nextBody
	}

	for (const secretKey of LEGACY_SECRET_KEYS) {
		if (secretKey in nextOptions) {
			Reflect.deleteProperty(nextOptions, secretKey)
		}
	}

	return {
		record: {
			...record,
			options: nextOptions
		},
		modified: true
	}
}

/**
 * Sanitizes request options for persistent offline queue storage, stripping credentials and key material.
 */
export async function sanitizeQueuedOptions(options: any, maxPayloadSizeBytes: number): Promise<any> {
	if (!options) return {}

	const sanitized: any = { method: options.method }
	if (options.credentials) sanitized.credentials = options.credentials
	if (options.headers) sanitized.headers = normalizeHeadersRecord(options.headers, true)

	if (options.query) {
		try {
			sanitized.query = JSON.parse(JSON.stringify(options.query))
		} catch (err: any) {
			throw new Error(`[RequestQueue] Failed to serialize request query parameters: ${err?.message || 'circular structure'}`)
		}
	}

	if (options.body !== undefined) {
		try {
			const serializedBody = await serializeQueueBody(options.body)
			if (serializedBody && typeof serializedBody === 'object' && serializedBody.__katlux_encrypted_binary_payload) {
				stripLegacyBinaryWrapperSecrets(serializedBody)
			}
			const serialized = JSON.stringify(serializedBody)
			if (serialized && serialized.length > maxPayloadSizeBytes) {
				throw new Error(
					`[RequestQueue] Payload size (${(serialized.length / (1024 * 1024)).toFixed(2)} MB) exceeds maximum allowed size (${(maxPayloadSizeBytes / (1024 * 1024)).toFixed(2)} MB)`
				)
			}
			sanitized.body = JSON.parse(serialized)
		} catch (err: any) {
			if (err.message?.includes('exceeds maximum allowed size')) throw err
			throw new Error(`[RequestQueue] Failed to serialize request body: ${err?.message || 'circular structure'}`)
		}
	}

	return sanitized
}

