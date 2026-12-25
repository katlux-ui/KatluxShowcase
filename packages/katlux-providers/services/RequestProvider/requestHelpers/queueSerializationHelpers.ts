import type { IRequestOptions } from '../../types'

export const SENSITIVE_HEADER_KEYS = ['authorization', 'cookie', 'set-cookie', 'x-csrf-token']

export interface ISerializedFile {
	__katlux_type: 'File'
	name: string
	type: string
	lastModified: number
	data: string
}

export interface ISerializedBlob {
	__katlux_type: 'Blob'
	type: string
	data: string
}

export interface ISerializedFormData {
	__katlux_type: 'FormData'
	entries: Array<[string, string | ISerializedFile | ISerializedBlob]>
}

export interface ISerializedArrayBuffer {
	__katlux_type: 'ArrayBuffer'
	data: string
}

export interface ISerializedUint8Array {
	__katlux_type: 'Uint8Array'
	data: string
}

export interface ISerializedURLSearchParams {
	__katlux_type: 'URLSearchParams'
	data: string
}

export type TSerializedQueueBinary =
	| ISerializedFormData
	| ISerializedFile
	| ISerializedBlob
	| ISerializedArrayBuffer
	| ISerializedUint8Array
	| ISerializedURLSearchParams

export type TSerializedBody<T> =
	0 extends (1 & T) ? T :
	T extends FormData ? ISerializedFormData :
	T extends File ? ISerializedFile :
	T extends Blob ? ISerializedBlob :
	T extends ArrayBuffer ? ISerializedArrayBuffer :
	T extends ArrayBufferView ? ISerializedUint8Array :
	T extends URLSearchParams ? ISerializedURLSearchParams :
	T

export type TReconstitutedBody<T> =
	0 extends (1 & T) ? T :
	T extends ISerializedFormData ? FormData :
	T extends ISerializedFile ? File :
	T extends ISerializedBlob ? Blob :
	T extends ISerializedArrayBuffer ? ArrayBuffer :
	T extends ISerializedUint8Array ? Uint8Array :
	T extends ISerializedURLSearchParams ? URLSearchParams :
	T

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
		binary += String.fromCharCode(...chunk)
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
export function resolveFullRequestUrl(url: string, query?: unknown): string {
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

async function serializeBinaryOrFormFieldValue(val: unknown): Promise<string | ISerializedFile | ISerializedBlob> {
	if (typeof File !== 'undefined' && (val instanceof File || Object.prototype.toString.call(val) === '[object File]')) {
		const file = val as File
		const bytes = await readBlobAsUint8Array(file)
		return {
			__katlux_type: 'File',
			name: file.name,
			type: file.type || 'application/octet-stream',
			lastModified: file.lastModified,
			data: uint8ArrayToBase64(bytes)
		}
	}
	if (typeof Blob !== 'undefined' && (val instanceof Blob || Object.prototype.toString.call(val) === '[object Blob]')) {
		const blob = val as Blob
		const bytes = await readBlobAsUint8Array(blob)
		return {
			__katlux_type: 'Blob',
			type: blob.type || 'application/octet-stream',
			data: uint8ArrayToBase64(bytes)
		}
	}
	return typeof val === 'string' ? val : String(val)
}

interface IFormDataLike {
	entries?: () => IterableIterator<[string, unknown]>
	forEach?: (callback: (val: unknown, key: string) => void) => void
}

/**
 * Adapts binary and multipart payloads into JSON-serializable structures for offline storage.
 */
export function serializeQueueBody<T>(body: T): Promise<TSerializedBody<T>>
export async function serializeQueueBody(body: unknown): Promise<unknown> {
	if (body === undefined || body === null) return body

	const isFormData = typeof FormData !== 'undefined' && (
		body instanceof FormData ||
		Object.prototype.toString.call(body) === '[object FormData]'
	)
	if (isFormData) {
		const entries: Array<[string, string | ISerializedFile | ISerializedBlob]> = []
		const formData = body as IFormDataLike
		if (typeof formData.entries === 'function') {
			for (const [key, val] of formData.entries()) {
				entries.push([key, await serializeBinaryOrFormFieldValue(val)])
			}
		} else if (typeof formData.forEach === 'function') {
			const raw: Array<[string, unknown]> = []
			formData.forEach((val: unknown, key: string) => { raw.push([key, val]) })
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
		return { __katlux_type: 'ArrayBuffer', data: uint8ArrayToBase64(new Uint8Array(body as ArrayBuffer)) }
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
		return { __katlux_type: 'URLSearchParams', data: (body as URLSearchParams).toString() }
	}

	return body
}

interface ISerializedBodyShape {
	__katlux_type?: string
	entries?: Array<[string, unknown]>
	data?: string
	name?: string
	type?: string
	lastModified?: number
}

/**
 * Reconstitutes serialized offline payloads back into live `FormData`, `Blob`, `File`, or typed arrays.
 */
export function reconstituteQueueBody<T>(body: T): TReconstitutedBody<T>
export function reconstituteQueueBody(body: unknown): unknown {
	if (!body || typeof body !== 'object') return body

	const typed = body as ISerializedBodyShape

	if (typed.__katlux_type === 'FormData' && Array.isArray(typed.entries)) {
		if (typeof FormData === 'undefined') return body
		const fd = new FormData()
		for (const [key, val] of typed.entries) {
			if (val && typeof val === 'object' && (val as ISerializedBodyShape).__katlux_type === 'File') {
				const fileShape = val as ISerializedFile
				const u8 = base64ToUint8Array(fileShape.data)
				if (typeof File !== 'undefined') {
					fd.append(key, new File([u8 as BlobPart], fileShape.name, {
						type: fileShape.type || 'application/octet-stream',
						lastModified: fileShape.lastModified
					}), fileShape.name)
				} else if (typeof Blob !== 'undefined') {
					fd.append(key, new Blob([u8 as BlobPart], { type: fileShape.type || 'application/octet-stream' }), fileShape.name)
				}
			} else if (val && typeof val === 'object' && (val as ISerializedBodyShape).__katlux_type === 'Blob') {
				const blobShape = val as ISerializedBlob
				if (typeof Blob !== 'undefined') {
					fd.append(key, new Blob([base64ToUint8Array(blobShape.data) as BlobPart], { type: blobShape.type || 'application/octet-stream' }))
				}
			} else {
				fd.append(key, String(val))
			}
		}
		return fd
	}

	if (typed.__katlux_type === 'File') {
		const fileShape = typed as ISerializedFile
		const u8 = base64ToUint8Array(fileShape.data)
		if (typeof File !== 'undefined') {
			return new File([u8 as BlobPart], fileShape.name, {
				type: fileShape.type || 'application/octet-stream',
				lastModified: fileShape.lastModified
			})
		}
		return typeof Blob !== 'undefined' ? new Blob([u8 as BlobPart], { type: fileShape.type || 'application/octet-stream' }) : u8
	}

	if (typed.__katlux_type === 'Blob') {
		const blobShape = typed as ISerializedBlob
		const u8 = base64ToUint8Array(blobShape.data)
		return typeof Blob !== 'undefined' ? new Blob([u8 as BlobPart], { type: blobShape.type || 'application/octet-stream' }) : u8
	}

	if (typed.__katlux_type === 'ArrayBuffer') {
		const u8 = base64ToUint8Array((typed as ISerializedArrayBuffer).data)
		return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength)
	}

	if (typed.__katlux_type === 'Uint8Array') {
		return base64ToUint8Array((typed as ISerializedUint8Array).data)
	}

	if (typed.__katlux_type === 'URLSearchParams') {
		return typeof URLSearchParams !== 'undefined' ? new URLSearchParams((typed as ISerializedURLSearchParams).data) : typed.data
	}

	return body
}

interface IForEachHeadersLike {
	forEach: (callback: (value: unknown, key: unknown) => void) => void
}

/**
 * Extracts normalized headers into a plain string map, optionally stripping sensitive credentials.
 */
export function normalizeHeadersRecord(headers: unknown, stripSensitive: boolean = false): Record<string, string> {
	const result: Record<string, string> = {}
	if (!headers) return result
	const sensitiveSet = stripSensitive ? new Set(SENSITIVE_HEADER_KEYS.map(k => k.toLowerCase())) : null
	const setEntry = (key: unknown, value: unknown) => {
		const k = String(key)
		if (!sensitiveSet || !sensitiveSet.has(k.toLowerCase())) {
			result[k] = String(value)
		}
	}
	if (typeof (headers as IForEachHeadersLike).forEach === 'function') {
		(headers as IForEachHeadersLike).forEach((value, key) => setEntry(key, value))
	} else if (Array.isArray(headers)) {
		for (const [key, value] of headers as Array<[unknown, unknown]>) setEntry(key, value)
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

interface ILegacyEncryptionMeta {
	kid?: string
	keyId?: string
	activeKid?: string
	bindRequestContextAad?: boolean
	aad?: unknown
	baseAad?: unknown
	algorithm?: string
}

function migrateNonSecretEncryptionMetadata(target: Record<string, unknown>, enc: unknown): void {
	if (!enc || typeof enc !== 'object') return
	const meta = enc as ILegacyEncryptionMeta
	if (!target.kid && (meta.kid || meta.keyId || meta.activeKid)) {
		target.kid = meta.kid || meta.keyId || meta.activeKid
	}
	if (target.bindRequestContextAad === undefined && meta.bindRequestContextAad !== undefined) {
		target.bindRequestContextAad = meta.bindRequestContextAad
	}
	if (target.aad === undefined) {
		if (typeof meta.aad === 'string') {
			target.aad = meta.aad
		} else if (typeof meta.baseAad === 'string') {
			target.aad = meta.baseAad
		}
	}
	if (target.algorithm === undefined && meta.algorithm) {
		target.algorithm = meta.algorithm
	}
}

function stripLegacyBinaryWrapperSecrets(wrapper: Record<string, unknown>): boolean {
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
export function sanitizeLegacyQueueRecord<T extends { options?: IRequestOptions }>(record: T): { record: T; modified: boolean } {
	if (!record || typeof record !== 'object' || !record.options || typeof record.options !== 'object') {
		return { record, modified: false }
	}

	const options = record.options as Record<string, unknown>
	const hasLegacyOptionSecret = LEGACY_SECRET_KEYS.some(secretKey => secretKey in options)
	const body = options.body as Record<string, unknown> | undefined
	const isEncryptedBinaryWrapper = Boolean(body && typeof body === 'object' && body.__katlux_encrypted_binary_payload)
	const hasLegacyBodySecret = isEncryptedBinaryWrapper && LEGACY_SECRET_KEYS.some(secretKey => secretKey in body!)

	if (!hasLegacyOptionSecret && !hasLegacyBodySecret) {
		return { record, modified: false }
	}

	const nextOptions: Record<string, unknown> = { ...options }
	if (isEncryptedBinaryWrapper && body) {
		const nextBody = { ...body }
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
			options: nextOptions as IRequestOptions
		},
		modified: true
	}
}

/**
 * Sanitizes request options for persistent offline queue storage, stripping credentials and key material.
 */
export async function sanitizeQueuedOptions(
	options: IRequestOptions | Record<string, unknown> | null | undefined,
	maxPayloadSizeBytes: number
): Promise<IRequestOptions> {
	if (!options) return {}

	const opts = options as Partial<IRequestOptions> & Record<string, unknown>
	const sanitized: Record<string, unknown> = { method: opts.method }
	if (opts.credentials) sanitized.credentials = opts.credentials
	if (opts.headers) sanitized.headers = normalizeHeadersRecord(opts.headers, true)

	if (opts.query) {
		try {
			sanitized.query = JSON.parse(JSON.stringify(opts.query))
		} catch (err: unknown) {
			const message = err instanceof Error ? err.message : undefined
			throw new Error(`[RequestQueue] Failed to serialize request query parameters: ${message || 'circular structure'}`, { cause: err })
		}
	}

	if (opts.body !== undefined) {
		try {
			const serializedBody = await serializeQueueBody(opts.body)
			if (serializedBody && typeof serializedBody === 'object' && '__katlux_encrypted_binary_payload' in serializedBody && (serializedBody as Record<string, unknown>).__katlux_encrypted_binary_payload) {
				stripLegacyBinaryWrapperSecrets(serializedBody as Record<string, unknown>)
			}
			const serialized = JSON.stringify(serializedBody)
			if (serialized && serialized.length > maxPayloadSizeBytes) {
				throw new Error(
					`[RequestQueue] Payload size (${(serialized.length / (1024 * 1024)).toFixed(2)} MB) exceeds maximum allowed size (${(maxPayloadSizeBytes / (1024 * 1024)).toFixed(2)} MB)`
				)
			}
			sanitized.body = JSON.parse(serialized)
		} catch (err: unknown) {
			const message = err instanceof Error ? err.message : undefined
			if (message?.includes('exceeds maximum allowed size')) throw err
			throw new Error(`[RequestQueue] Failed to serialize request body: ${message || 'circular structure'}`, { cause: err })
		}
	}

	return sanitized as IRequestOptions
}

