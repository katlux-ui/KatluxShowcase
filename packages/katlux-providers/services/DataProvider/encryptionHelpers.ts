import type { IProviderEncryptionOptions, IEncryptionProvider, IEncryptionContext } from '../types'
import { CWebCryptoEncryptionProvider } from '../EncryptionProvider/CWebCryptoEncryptionProvider'
import { createEncryptionProvider } from '../EncryptionProvider/encryptionFactory'
import { pickEncryptionContext } from '../EncryptionProvider/encryptionHelpers'

export interface ISetDataChunkedOptions {
	chunkSize?: number
	onProgress?: (progress: { processed: number; total: number; percent: number }) => void
	yieldStrategy?: 'microtask' | 'timeout'
}

const providerCache = new WeakMap<IProviderEncryptionOptions, IEncryptionProvider>()

export function getCipherProvider(encryption?: IProviderEncryptionOptions): IEncryptionProvider | undefined {
	if (!encryption?.enabled) return undefined
	let cached = providerCache.get(encryption)
	if (!cached) {
		cached = createEncryptionProvider(encryption)
		providerCache.set(encryption, cached)
	}
	return cached
}

export function clearCachedCipherProvider(encryption?: IProviderEncryptionOptions): void {
	if (encryption && providerCache.has(encryption)) {
		const provider = providerCache.get(encryption)
		if (provider && typeof provider.dispose === 'function') {
			try { provider.dispose() } catch { /* ignore best-effort cipher disposal error */ }
		} else if (provider && typeof provider.clearKeys === 'function') {
			try { provider.clearKeys() } catch { /* ignore best-effort key cleanup error */ }
		}
		providerCache.delete(encryption)
	}
}

export function isDataEncrypted(provider?: IEncryptionProvider, data?: unknown): boolean {
	if (!data || typeof data !== 'object') return false
	const record = data as Record<string, unknown>
	if (record.__encrypted === true) return true
	if (provider && typeof provider.isEncrypted === 'function') {
		if (provider.isEncrypted(data)) return true
	} else if (CWebCryptoEncryptionProvider.isEncrypted(data)) {
		return true
	}
	if (Array.isArray(data)) {
		const sampleLimit = Math.min(data.length, 64)
		for (let i = 0; i < sampleLimit; i++) {
			const item = data[i]
			if (item !== undefined && item !== null && typeof item === 'object' && isDataEncrypted(provider, item)) {
				return true
			}
		}
		if (data.length > sampleLimit) {
			const last = data[data.length - 1]
			if (last !== undefined && last !== null && typeof last === 'object' && isDataEncrypted(provider, last)) {
				return true
			}
		}
		return false
	}
	if (record.data && typeof record.data === 'object' && isDataEncrypted(provider, record.data)) {
		return true
	}
	if (record.items && typeof record.items === 'object' && isDataEncrypted(provider, record.items)) {
		return true
	}
	if (record.rows && typeof record.rows === 'object' && isDataEncrypted(provider, record.rows)) {
		return true
	}
	for (const key of Object.keys(record)) {
		const val = record[key]
		if (
			val &&
			typeof val === 'object' &&
			((val as { __encrypted?: unknown }).__encrypted === true ||
				(provider?.isEncrypted ? provider.isEncrypted(val) : CWebCryptoEncryptionProvider.isEncrypted(val)))
		) {
			return true
		}
	}
	return false
}

export function buildEncryptionContext(encryption?: IProviderEncryptionOptions, url?: string, _defaultIdKey?: string): IEncryptionContext {
	return pickEncryptionContext(encryption, { url })
}

export async function decryptPageRows<T = unknown>(
	rows: T[],
	encryption?: IProviderEncryptionOptions,
	apiUrl?: string,
	idKey?: string
): Promise<{ rows: T[]; decrypted: boolean }> {
	if (!encryption?.enabled || !rows || rows.length === 0) {
		return { rows, decrypted: false }
	}
	const isServer = typeof window === 'undefined'
	if (isServer && encryption.decryptOnSSR !== true) {
		return { rows, decrypted: false }
	}
	const cipherProvider = getCipherProvider(encryption)
	if (!cipherProvider) {
		return { rows, decrypted: false }
	}
	const hasEncryptedRows = rows.some(row => {
		if (!row || typeof row !== 'object') return false
		const record = row as Record<string, unknown>
		if (record.__encrypted === true) return true
		if (encryption?.fields && encryption.fields.length > 0) {
			return encryption.fields.some(f => {
				const fieldVal = record[f]
				return Boolean(fieldVal && typeof fieldVal === 'object' && (fieldVal as { __encrypted?: unknown }).__encrypted === true)
			})
		}
		return isDataEncrypted(cipherProvider, row)
	})
	if (!hasEncryptedRows && !encryption?.strict) {
		return { rows, decrypted: false }
	}

	const ctx = buildEncryptionContext(encryption, apiUrl, idKey)
	const decryptedRows = (await cipherProvider.decrypt(rows, ctx)) as T[]
	return { rows: decryptedRows, decrypted: true }
}

export async function encryptRows<T = unknown>(
	rows: T[],
	encryption?: IProviderEncryptionOptions,
	apiUrl?: string,
	idKey?: string
): Promise<T[]> {
	if (!encryption?.enabled || !rows || rows.length === 0) {
		return rows
	}
	const cipherProvider = getCipherProvider(encryption)
	if (!cipherProvider) {
		return rows
	}
	if (encryption.fields && encryption.fields.length > 0) {
		let allEncrypted = true
		const fields = encryption.fields
		for (let i = 0; i < rows.length; i++) {
			const item = rows[i] as Record<string, unknown>
			if (item && typeof item === 'object') {
				for (let f = 0; f < fields.length; f++) {
					const val = item[fields[f]]
					const isEnc = cipherProvider.isEncrypted?.(val) ?? CWebCryptoEncryptionProvider.isEncrypted(val)
					if (val !== undefined && val !== null && !isEnc) {
						allEncrypted = false
						break
					}
				}
				if (!allEncrypted) break
			}
		}
		if (allEncrypted) {
			return rows
		}
	}
	const ctx = buildEncryptionContext(encryption, apiUrl, idKey)
	if (typeof cipherProvider.warmupKey === 'function') {
		await cipherProvider.warmupKey(ctx)
	}
	return (await cipherProvider.encrypt(rows, ctx)) as T[]
}

export async function encryptRowsChunked<T = unknown>(
	rows: T[],
	encryption: IProviderEncryptionOptions,
	options?: ISetDataChunkedOptions,
	apiUrl?: string,
	idKey?: string,
	onChunkEncrypted?: (chunkPlain: T[], chunkEncrypted: T[], chunkStartIndex: number) => Promise<void> | void
): Promise<T[]> {
	if (!encryption?.enabled || !rows || rows.length === 0) {
		options?.onProgress?.({ processed: rows ? rows.length : 0, total: rows ? rows.length : 0, percent: 100 })
		return rows
	}
	const cipherProvider = getCipherProvider(encryption)
	if (!cipherProvider) {
		options?.onProgress?.({ processed: rows.length, total: rows.length, percent: 100 })
		return rows
	}

	if (!onChunkEncrypted && encryption.fields && encryption.fields.length > 0) {
		let allEncrypted = true
		const fields = encryption.fields
		for (let i = 0; i < rows.length; i++) {
			const item = rows[i] as Record<string, unknown>
			if (item && typeof item === 'object') {
				for (let f = 0; f < fields.length; f++) {
					const val = item[fields[f]]
					const isEnc = cipherProvider.isEncrypted?.(val) ?? CWebCryptoEncryptionProvider.isEncrypted(val)
					if (val !== undefined && val !== null && !isEnc) {
						allEncrypted = false
						break
					}
				}
				if (!allEncrypted) break
			}
		}
		if (allEncrypted) {
			options?.onProgress?.({ processed: rows.length, total: rows.length, percent: 100 })
			return rows
		}
	}

	const ctx = buildEncryptionContext(encryption, apiUrl, idKey)
	if (typeof cipherProvider.warmupKey === 'function') {
		await cipherProvider.warmupKey(ctx)
	}

	const chunkSize = options?.chunkSize && options.chunkSize > 0 ? options.chunkSize : 1000
	const total = rows.length
	const yieldFn = options?.yieldStrategy === 'microtask'
		? () => new Promise<void>(resolve => queueMicrotask(resolve))
		: () => new Promise<void>(resolve => setTimeout(resolve, 0))

	const result: T[] = new Array(total)
	let processed = 0

	for (let i = 0; i < total; i += chunkSize) {
		const chunk = rows.slice(i, i + chunkSize)
		const encryptedChunk = (await cipherProvider.encrypt(chunk, ctx)) as T[]
		if (onChunkEncrypted) {
			await onChunkEncrypted(chunk, encryptedChunk, i)
		}
		for (let j = 0; j < encryptedChunk.length; j++) {
			result[i + j] = encryptedChunk[j]
		}
		processed += chunk.length
		const percent = Math.min(100, Math.round((processed / total) * 100))
		options?.onProgress?.({ processed, total, percent })

		if (processed < total) {
			await yieldFn()
		}
	}

	return result
}
