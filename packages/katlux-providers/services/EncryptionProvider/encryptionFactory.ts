import type {
	IBaseEncryptionProviderOptions,
	ICWebCryptoAESCBCOptions,
	IEncryptionOperationOptions,
	IEncryptionProvider,
	IKeyPair,
	IProviderEncryptionOptions,
	TAesCbcAlgorithm,
	TAesGcmAlgorithm,
	TCbcKeyProvider,
	TECDHAlgorithm,
	TKeyProvider,
	TNodeCryptoAlgorithm,
	TRSAAlgorithm
} from './types'
import { CWebCryptoEncryptionProvider, type ICWebCryptoOptions } from './CWebCryptoEncryptionProvider'
import { CWebCryptoAESCBCProvider } from './CWebCryptoAESCBCProvider'
import { CRSAEncryptionProvider } from './CRSAEncryptionProvider'
import { CECDHEncryptionProvider, type TECDHCurve } from './CECDHEncryptionProvider'
import { CNodeCryptoEncryptionProvider, type ICNodeCryptoOptions } from './CNodeCryptoEncryptionProvider'
import { pickProviderOptions } from './encryptionHelpers'

const AES_GCM_ALGORITHMS: ReadonlySet<string> = new Set<string>(
	Object.keys({
		'AES-GCM': true,
		'AES-GCM-128': true,
		'AES-GCM-256': true,
		'AES-256-GCM': true,
		'AES': true,
		'AES-256': true
	} satisfies Record<TAesGcmAlgorithm, true>)
)

const AES_CBC_ALGORITHMS: ReadonlySet<string> = new Set<string>(
	Object.keys({
		'AES-CBC': true,
		'AES-CBC-128': true,
		'AES-CBC-256': true,
		'AES-CBC-128+HMAC-SHA256': true,
		'AES-CBC-256+HMAC-SHA256': true,
		'AES-CBC-128+HMAC-SHA-256': true,
		'AES-CBC-256+HMAC-SHA-256': true
	} satisfies Record<TAesCbcAlgorithm, true>)
)

const NODE_CRYPTO_ALGORITHMS: ReadonlySet<string> = new Set<string>(
	Object.keys({
		'NODE-CRYPTO': true,
		'NODE': true
	} satisfies Record<TNodeCryptoAlgorithm, true>)
)

const RSA_ALGORITHMS: ReadonlySet<string> = new Set<string>(
	Object.keys({
		'RSA-OAEP': true,
		'RSA-OAEP-2048': true,
		'RSA-OAEP-4096': true,
		'RSA-OAEP+AES-GCM': true,
		'RSA-OAEP-2048+AES-GCM-256': true,
		'RSA-OAEP-4096+AES-GCM-256': true
	} satisfies Record<TRSAAlgorithm, true>)
)

const ECDH_ALGORITHMS: ReadonlySet<string> = new Set<string>(
	Object.keys({
		'ECDH': true,
		'ECDH-P-256': true,
		'ECDH-P-384': true,
		'ECDH-P-521': true,
		'ECDH+AES-GCM': true,
		'ECDH-P-256+AES-GCM-256': true,
		'ECDH-P-384+AES-GCM-256': true,
		'ECDH-P-521+AES-GCM-256': true
	} satisfies Record<TECDHAlgorithm, true>)
)

interface IAsymmetricKeyObject {
	publicKey?: CryptoKey
	privateKey?: CryptoKey
	recipientPublicKey?: CryptoKey
	recipientPrivateKey?: CryptoKey
	type?: string
	curve?: TECDHCurve
}

export type IAesGcmProviderCreateOptions = ICWebCryptoOptions & {
	key?: TKeyProvider
}

export type IAesCbcProviderCreateOptions = ICWebCryptoAESCBCOptions & {
	key?: TCbcKeyProvider
}

export type INodeCryptoProviderCreateOptions = ICNodeCryptoOptions & {
	key?: TKeyProvider
}

export type IRSAProviderCreateOptions = IBaseEncryptionProviderOptions &
	Pick<IEncryptionOperationOptions, 'publicKey' | 'privateKey' | 'recipientPublicKey' | 'recipientPrivateKey'> & {
		key?: CryptoKey | IKeyPair
	}

export type IECDHProviderCreateOptions = IBaseEncryptionProviderOptions &
	Pick<IEncryptionOperationOptions, 'publicKey' | 'privateKey' | 'recipientPublicKey' | 'recipientPrivateKey'> & {
		key?: CryptoKey | IKeyPair
		curve?: TECDHCurve
	}

export type TCustomFactoryOptions<T extends IEncryptionProvider> = IProviderEncryptionOptions & {
	customProvider: T
}

export type TNodeCryptoFactoryOptions =
	| (Omit<IProviderEncryptionOptions, 'algorithm' | 'sync' | 'customProvider'> & {
		algorithm: TNodeCryptoAlgorithm
		sync?: boolean
		customProvider?: undefined
	})
	| (Omit<IProviderEncryptionOptions, 'algorithm' | 'sync' | 'customProvider'> & {
		algorithm?: TAesGcmAlgorithm
		sync: true
		customProvider?: undefined
	})

export type TRSAFactoryOptions = Omit<IProviderEncryptionOptions, 'algorithm' | 'sync' | 'customProvider'> & {
	algorithm: TRSAAlgorithm
	sync?: false
	customProvider?: undefined
}

export type TECDHFactoryOptions = Omit<IProviderEncryptionOptions, 'algorithm' | 'sync' | 'customProvider'> & {
	algorithm: TECDHAlgorithm
	sync?: false
	customProvider?: undefined
}

export type TAesCbcFactoryOptions = Omit<IProviderEncryptionOptions, 'algorithm' | 'sync' | 'customProvider'> & {
	algorithm: TAesCbcAlgorithm
	sync?: false
	customProvider?: undefined
}

export type TAesGcmFactoryOptions = Omit<IProviderEncryptionOptions, 'algorithm' | 'sync' | 'customProvider'> & {
	algorithm?: TAesGcmAlgorithm
	sync?: false
	customProvider?: undefined
}

/**
 * Canonical static factory for creating Katlux encryption providers with strict compile-time
 * algorithm type safety and concrete provider return-type inference.
 *
 * Mirrors Katlux's `CacheProviderFactory` and `QueueStorageFactory` conventions:
 * - `EncryptionProviderFactory.create({ algorithm: EEncryptionAlgorithm.*, ... })`
 * - `EncryptionProviderFactory.aesGcm(options)`
 * - `EncryptionProviderFactory.aesCbc(options)`
 * - `EncryptionProviderFactory.node(options)`
 * - `EncryptionProviderFactory.rsa(options)`
 * - `EncryptionProviderFactory.ecdh(options)`
 */
export class EncryptionProviderFactory {
	/** Creates a custom provider directly when `customProvider` is supplied. */
	static create<T extends IEncryptionProvider>(options: TCustomFactoryOptions<T>): T
	/** Creates a synchronous Node.js AES-GCM provider (`CNodeCryptoEncryptionProvider`). */
	static create(options: TNodeCryptoFactoryOptions): CNodeCryptoEncryptionProvider
	/** Creates an asymmetric/hybrid RSA-OAEP provider (`CRSAEncryptionProvider`). */
	static create(options: TRSAFactoryOptions): CRSAEncryptionProvider
	/** Creates an asymmetric/hybrid ECDH provider (`CECDHEncryptionProvider`). */
	static create(options: TECDHFactoryOptions): CECDHEncryptionProvider
	/** Creates an authenticated AES-CBC + HMAC-SHA-256 provider (`CWebCryptoAESCBCProvider`). */
	static create(options: TAesCbcFactoryOptions): CWebCryptoAESCBCProvider
	/** Creates a native Web Crypto AES-GCM provider (`CWebCryptoEncryptionProvider`, default). */
	static create(options?: TAesGcmFactoryOptions): CWebCryptoEncryptionProvider
	/** Creates the appropriate `IEncryptionProvider` from dynamic `IProviderEncryptionOptions`. */
	static create(options?: IProviderEncryptionOptions): IEncryptionProvider
	static create(options: IProviderEncryptionOptions = {}): IEncryptionProvider {
		if (options.customProvider) {
			return options.customProvider
		}

		const rawAlg = String(options.algorithm ?? 'AES-GCM').toUpperCase().replace(/\s+/g, '')
		let alg: 'RSA-OAEP' | 'ECDH' | 'NODE-CRYPTO' | 'AES-CBC' | 'AES-GCM' | undefined
		if (RSA_ALGORITHMS.has(rawAlg)) {
			alg = 'RSA-OAEP'
		} else if (ECDH_ALGORITHMS.has(rawAlg)) {
			alg = 'ECDH'
		} else if (NODE_CRYPTO_ALGORITHMS.has(rawAlg)) {
			alg = 'NODE-CRYPTO'
		} else if (AES_CBC_ALGORITHMS.has(rawAlg)) {
			alg = 'AES-CBC'
		} else if (AES_GCM_ALGORITHMS.has(rawAlg)) {
			alg = 'AES-GCM'
		}

		if (!alg) {
			throw new Error(
				`[createEncryptionProvider] Unsupported algorithm: '${options.algorithm}'. ` +
				`Supported algorithms: 'AES-GCM', 'AES-CBC', 'RSA-OAEP', 'ECDH', 'NODE-CRYPTO'.`
			)
		}

		const constructorOptions = pickProviderOptions(options)

		if (options.sync || alg === 'NODE-CRYPTO') {
			if (options.sync && alg !== 'AES-GCM' && alg !== 'NODE-CRYPTO') {
				throw new Error(`[createEncryptionProvider] 'sync: true' is only supported with AES-GCM / NODE-CRYPTO. Algorithm '${options.algorithm}' does not support synchronous operation.`)
			}
			return new CNodeCryptoEncryptionProvider(options.key as TKeyProvider | undefined, constructorOptions)
		}

		if (alg === 'AES-CBC') {
			return new CWebCryptoAESCBCProvider(options.key as TCbcKeyProvider | undefined, constructorOptions)
		}

		if (alg === 'RSA-OAEP') {
			if (typeof options.key === 'string') {
				console.warn('[createEncryptionProvider] Warning: RSA-OAEP requires CryptoKey instances (publicKey/privateKey), not string passphrases. Pass valid CryptoKeys or use AES-GCM for string passphrases.')
			}
			const keyObj = (typeof options.key === 'object' && options.key !== null) ? (options.key as IAsymmetricKeyObject) : undefined
			const pub = options.publicKey || options.recipientPublicKey || keyObj?.publicKey || keyObj?.recipientPublicKey || (keyObj?.type === 'public' ? (keyObj as CryptoKey) : undefined)
			const priv = options.privateKey || options.recipientPrivateKey || keyObj?.privateKey || keyObj?.recipientPrivateKey || (keyObj?.type === 'private' ? (keyObj as CryptoKey) : undefined)
			return new CRSAEncryptionProvider({
				...constructorOptions,
				...(pub !== undefined ? { publicKey: pub } : {}),
				...(priv !== undefined ? { privateKey: priv } : {})
			})
		}

		if (alg === 'ECDH') {
			if (typeof options.key === 'string') {
				console.warn('[createEncryptionProvider] Warning: ECDH requires CryptoKey instances (recipientPublicKey/recipientPrivateKey), not string passphrases. Pass valid CryptoKeys or use AES-GCM for string passphrases.')
			}
			const keyObj = (typeof options.key === 'object' && options.key !== null) ? (options.key as IAsymmetricKeyObject) : undefined
			const pub = options.recipientPublicKey || options.publicKey || keyObj?.recipientPublicKey || keyObj?.publicKey || (keyObj?.type === 'public' ? (keyObj as CryptoKey) : undefined)
			const priv = options.recipientPrivateKey || options.privateKey || keyObj?.recipientPrivateKey || keyObj?.privateKey || (keyObj?.type === 'private' ? (keyObj as CryptoKey) : undefined)
			const algCurve = rawAlg.includes('P-521') ? 'P-521' : rawAlg.includes('P-384') ? 'P-384' : rawAlg.includes('P-256') ? 'P-256' : undefined
			const curve = options.curve || keyObj?.curve || ((pub?.algorithm as Partial<EcKeyAlgorithm> | undefined)?.namedCurve as TECDHCurve | undefined) || ((priv?.algorithm as Partial<EcKeyAlgorithm> | undefined)?.namedCurve as TECDHCurve | undefined) || algCurve
			return new CECDHEncryptionProvider({
				...constructorOptions,
				...(pub !== undefined ? { recipientPublicKey: pub } : {}),
				...(priv !== undefined ? { recipientPrivateKey: priv } : {}),
				...(curve !== undefined ? { curve } : {})
			})
		}

		return new CWebCryptoEncryptionProvider(options.key as TKeyProvider | undefined, constructorOptions)
	}

	/** Creates a native Web Crypto AES-256-GCM provider (`CWebCryptoEncryptionProvider`). */
	static aesGcm(options: IAesGcmProviderCreateOptions = {}): CWebCryptoEncryptionProvider {
		return CWebCryptoEncryptionProvider.create(options)
	}

	/** Creates an authenticated AES-CBC-256 + HMAC-SHA-256 provider (`CWebCryptoAESCBCProvider`). */
	static aesCbc(options: IAesCbcProviderCreateOptions = {}): CWebCryptoAESCBCProvider {
		return CWebCryptoAESCBCProvider.create(options)
	}

	/** Creates a synchronous Node.js AES-256-GCM provider (`CNodeCryptoEncryptionProvider`). */
	static node(options: INodeCryptoProviderCreateOptions = {}): CNodeCryptoEncryptionProvider {
		return CNodeCryptoEncryptionProvider.create(options)
	}

	/** Creates an asymmetric / hybrid RSA-OAEP + AES-GCM provider (`CRSAEncryptionProvider`). */
	static rsa(options: IRSAProviderCreateOptions = {}): CRSAEncryptionProvider {
		return EncryptionProviderFactory.create({ ...options, algorithm: 'RSA-OAEP' })
	}

	/** Creates a forward-secure ephemeral ECDH + HKDF + AES-GCM provider (`CECDHEncryptionProvider`). */
	static ecdh(options: IECDHProviderCreateOptions = {}): CECDHEncryptionProvider {
		return EncryptionProviderFactory.create({ ...options, algorithm: 'ECDH' })
	}
}

/**
 * Functional alias for `EncryptionProviderFactory.create(options)` with identical strict algorithm
 * type checking and concrete provider return-type inference.
 */
export function createEncryptionProvider<T extends IEncryptionProvider>(options: TCustomFactoryOptions<T>): T
export function createEncryptionProvider(options: TNodeCryptoFactoryOptions): CNodeCryptoEncryptionProvider
export function createEncryptionProvider(options: TRSAFactoryOptions): CRSAEncryptionProvider
export function createEncryptionProvider(options: TECDHFactoryOptions): CECDHEncryptionProvider
export function createEncryptionProvider(options: TAesCbcFactoryOptions): CWebCryptoAESCBCProvider
export function createEncryptionProvider(options?: TAesGcmFactoryOptions): CWebCryptoEncryptionProvider
export function createEncryptionProvider(options?: IProviderEncryptionOptions): IEncryptionProvider
export function createEncryptionProvider(options: IProviderEncryptionOptions = {}): IEncryptionProvider {
	return EncryptionProviderFactory.create(options)
}
