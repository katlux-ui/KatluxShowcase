export interface IEncryptedPayload {
	__encrypted: true
	ciphertext: string
	iv: string
	tag?: string
	alg: string
}

export type TKeyProvider = string | CryptoKey | (() => string | Promise<string> | CryptoKey)

export interface IEncryptionContext {
	url?: string
	method?: string
	isServer?: boolean
	fields?: string[]
	[key: string]: any
}

export interface IEncryptionProvider {
	encrypt(data: any, options?: IEncryptionContext): Promise<IEncryptedPayload | any>
	decrypt(payload: IEncryptedPayload | any, options?: IEncryptionContext): Promise<any>
}

export interface IProviderEncryptionOptions {
	/** Enable or disable encryption */
	enabled?: boolean
	/** Secret key, passphrase, CryptoKey, or async key provider function */
	key?: TKeyProvider
	/**
	 * Whether decryption is permitted during Server-Side Rendering (SSR).
	 * If false, server will not decrypt data into memory or SSR transfer payloads.
	 * Decryption will be deferred to the client upon hydration.
	 * Defaults to true.
	 */
	decryptOnSSR?: boolean
	/** Optional list of field names to encrypt/decrypt (if omitted, full payload is encrypted) */
	fields?: string[]
	/** Cryptographic algorithm identifier (defaults to 'AES-GCM') */
	algorithm?: 'AES-GCM' | string
	/** Custom encryption provider instance implementing IEncryptionProvider */
	customProvider?: IEncryptionProvider
}
