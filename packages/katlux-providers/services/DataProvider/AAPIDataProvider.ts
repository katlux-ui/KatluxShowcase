import { ECacheStrategy } from '../types';
import type { IDataProviderOptions, IProviderEncryptionOptions, IEncryptionProvider, IEncryptionContext } from '../types';
import { RequestProvider } from '../RequestProvider/RequestProvider';
import { CWebCryptoEncryptionProvider } from '../EncryptionProvider/CWebCryptoEncryptionProvider';
import { createEncryptionProvider } from '../EncryptionProvider/encryptionFactory';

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
			try { provider.dispose() } catch {}
		}
		providerCache.delete(encryption)
	}
}

export function isDataEncrypted(provider?: IEncryptionProvider, data?: any, visited: WeakSet<object> = new WeakSet()): boolean {
	if (!data || typeof data !== 'object') return false
	if (visited.has(data)) return false
	visited.add(data)
	if (provider && typeof provider.isEncrypted === 'function') {
		if (provider.isEncrypted(data)) return true
	} else if (CWebCryptoEncryptionProvider.isEncrypted(data)) {
		return true
	}
	if (Array.isArray(data)) {
		return data.some(item => isDataEncrypted(provider, item, visited))
	}
	for (const key of Object.keys(data)) {
		const val = data[key]
		if (val && typeof val === 'object' && (val.__encrypted === true || isDataEncrypted(provider, val, visited))) {
			return true
		}
	}
	return false
}

export function buildEncryptionContext(encryption?: IProviderEncryptionOptions, url?: string, _defaultIdKey?: string): IEncryptionContext {
	return {
		url,
		key: encryption?.key,
		valueEncryption: encryption?.valueEncryption,
		fields: encryption?.fields,
		publicKey: encryption?.publicKey,
		privateKey: encryption?.privateKey,
		recipientPublicKey: encryption?.recipientPublicKey,
		recipientPrivateKey: encryption?.recipientPrivateKey,
		curve: encryption?.curve,
		kdf: encryption?.kdf,
		kdfIterations: encryption?.kdfIterations,
		kdfHash: encryption?.kdfHash,
		kdfSalt: encryption?.kdfSalt,
		info: encryption?.info
	}
}

export async function decryptPageRows<T = any>(
	rows: T[],
	encryption?: IProviderEncryptionOptions,
	apiUrl?: string,
	idKey?: string
): Promise<{ rows: T[]; decrypted: boolean }> {
	if (!encryption?.enabled || !rows || rows.length === 0) {
		return { rows, decrypted: false }
	}
	const cipherProvider = getCipherProvider(encryption)
	if (!cipherProvider) {
		return { rows, decrypted: false }
	}
	if (!rows.some(row => isDataEncrypted(cipherProvider, row))) {
		return { rows, decrypted: false }
	}

	const ctx = buildEncryptionContext(encryption, apiUrl, idKey)
	const decryptedRows = await cipherProvider.decrypt(rows, ctx)
	return { rows: decryptedRows, decrypted: true }
}

export abstract class AAPIDataProvider {
	apiUrl: string = ""
	cacheStrategy: ECacheStrategy | null = null
	cacheLifetime: number = 60 * 1000
	requestProvider: RequestProvider = new RequestProvider()
	refreshOnMutation: boolean | undefined = undefined
	encryption?: IProviderEncryptionOptions

	constructor(options?: IDataProviderOptions) {
		if (options?.cacheStrategy) this.cacheStrategy = options.cacheStrategy
		if (options?.cacheLifetime) this.cacheLifetime = options.cacheLifetime
		if (options?.refreshOnMutation !== undefined) this.refreshOnMutation = options.refreshOnMutation
		if (options?.encryption) {
			this.encryption = options.encryption
			this.requestProvider.setEncryption(options.encryption)
		}
	}

	setEncryption(encryption?: IProviderEncryptionOptions): void {
		if (this.encryption && this.encryption !== encryption) {
			clearCachedCipherProvider(this.encryption)
		}
		this.encryption = encryption
		this.requestProvider.setEncryption(encryption)
	}

	clearEncryption(): void {
		if (this.encryption) {
			clearCachedCipherProvider(this.encryption)
		}
		this.encryption = undefined
		this.requestProvider.clearEncryption()
	}

	abstract setAPIUrl(url: string): void
	abstract create(item: any): Promise<void>
	abstract update(item: any): Promise<void>
	abstract delete(items: any[]): Promise<void>
}
