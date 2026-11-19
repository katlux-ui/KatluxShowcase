import type { IEncryptionProvider, IProviderEncryptionOptions, TKeyProvider } from './types'
import { CWebCryptoEncryptionProvider } from './CWebCryptoEncryptionProvider'
import { CWebCryptoAESCBCProvider } from './CWebCryptoAESCBCProvider'
import { CRSAEncryptionProvider } from './CRSAEncryptionProvider'
import { CECDHEncryptionProvider } from './CECDHEncryptionProvider'
import { CNodeCryptoEncryptionProvider } from './CNodeCryptoEncryptionProvider'

/**
 * Universal factory function that creates and returns the appropriate IEncryptionProvider
 * instance according to the configured algorithm and cryptographic options.
 *
 * Algorithm dispatch:
 * - 'AES-GCM' (default): CWebCryptoEncryptionProvider
 * - 'AES-CBC' | 'AES-CBC-256+HMAC-SHA-256': CWebCryptoAESCBCProvider
 * - 'RSA-OAEP' | 'RSA-*': CRSAEncryptionProvider
 * - 'ECDH' | 'ECDH-*': CECDHEncryptionProvider
 * - 'NODE-CRYPTO' | sync: true: CNodeCryptoEncryptionProvider
 */
export function createEncryptionProvider(options: IProviderEncryptionOptions = {}): IEncryptionProvider {
	if (options.customProvider) {
		return options.customProvider
	}

	const rawAlg = (options.algorithm || 'AES-GCM').toUpperCase().replace(/\s+/g, '')
	let alg = rawAlg
	if (alg.includes('GCM') || alg === 'AES' || alg === 'AES-256' || alg === 'AES256') {
		alg = 'AES-GCM'
	} else if (alg.includes('CBC')) {
		alg = 'AES-CBC'
	}

	if (options.sync || alg === 'NODE-CRYPTO' || alg === 'NODE') {
		if (options.sync && alg !== 'AES-GCM' && alg !== 'NODE-CRYPTO' && alg !== 'NODE') {
			throw new Error(`[createEncryptionProvider] 'sync: true' is only supported with AES-GCM / NODE-CRYPTO. Algorithm '${options.algorithm}' does not support synchronous operation.`)
		}
		return new CNodeCryptoEncryptionProvider(options.key as TKeyProvider | undefined, {
			kdf: options.kdf,
			kdfIterations: options.kdfIterations,
			kdfHash: options.kdfHash,
			kdfSalt: options.kdfSalt,
			info: options.info,
			kid: options.kid || options.keyId,
			keys: options.keys,
			activeKid: options.activeKid,
			allowedKids: options.allowedKids,
			allowedAlgorithms: options.allowedAlgorithms,
			allowInsecureKdf: options.allowInsecureKdf,
			allowUnboundAadFallback: options.allowUnboundAadFallback,
			maxAllowedIterations: options.maxAllowedIterations,
			maxSaltDerivations: options.maxSaltDerivations,
			hmacKey: options.hmacKey
		})
	}

	if (alg === 'AES-CBC') {
		return new CWebCryptoAESCBCProvider(options.key as TKeyProvider | undefined, {
			kdf: options.kdf,
			kdfIterations: options.kdfIterations,
			kdfHash: options.kdfHash,
			kdfSalt: options.kdfSalt,
			info: options.info,
			kid: options.kid || options.keyId,
			keys: options.keys,
			activeKid: options.activeKid,
			allowedKids: options.allowedKids,
			allowedAlgorithms: options.allowedAlgorithms,
			allowInsecureKdf: options.allowInsecureKdf,
			allowUnboundAadFallback: options.allowUnboundAadFallback,
			maxAllowedIterations: options.maxAllowedIterations,
			maxSaltDerivations: options.maxSaltDerivations,
			hmacKey: options.hmacKey
		})
	}

	if (alg === 'RSA-OAEP' || alg.startsWith('RSA')) {
		if (typeof options.key === 'string') {
			console.warn('[createEncryptionProvider] Warning: RSA-OAEP requires CryptoKey instances (publicKey/privateKey), not string passphrases. Pass valid CryptoKeys or use AES-GCM for string passphrases.')
		}
		const keyObj = (typeof options.key === 'object' && options.key !== null) ? (options.key as any) : undefined
		const pub = options.publicKey || options.recipientPublicKey || keyObj?.publicKey || keyObj?.recipientPublicKey || (keyObj?.type === 'public' ? keyObj : undefined)
		const priv = options.privateKey || options.recipientPrivateKey || keyObj?.privateKey || keyObj?.recipientPrivateKey || (keyObj?.type === 'private' ? keyObj : undefined)
		return new CRSAEncryptionProvider({
			publicKey: pub,
			privateKey: priv,
			kid: options.kid || options.keyId,
			keys: options.keys,
			activeKid: options.activeKid,
			allowedKids: options.allowedKids,
			allowedAlgorithms: options.allowedAlgorithms,
			allowInsecureKdf: options.allowInsecureKdf,
			allowUnboundAadFallback: options.allowUnboundAadFallback,
			maxAllowedIterations: options.maxAllowedIterations,
			maxSaltDerivations: options.maxSaltDerivations,
			hmacKey: options.hmacKey,
			pinningStore: options.pinningStore,
			pinEntityId: options.pinEntityId,
			pinningOptions: options.pinningOptions,
			senderSigningPrivateKey: options.senderSigningPrivateKey,
			senderVerifyPublicKey: options.senderVerifyPublicKey,
			requireSenderSignature: options.requireSenderSignature
		})
	}

	if (alg === 'ECDH' || alg.startsWith('ECDH')) {
		if (typeof options.key === 'string') {
			console.warn('[createEncryptionProvider] Warning: ECDH requires CryptoKey instances (recipientPublicKey/recipientPrivateKey), not string passphrases. Pass valid CryptoKeys or use AES-GCM for string passphrases.')
		}
		const keyObj = (typeof options.key === 'object' && options.key !== null) ? (options.key as any) : undefined
		const pub = options.recipientPublicKey || options.publicKey || keyObj?.recipientPublicKey || keyObj?.publicKey || (keyObj?.type === 'public' ? keyObj : undefined)
		const priv = options.recipientPrivateKey || options.privateKey || keyObj?.recipientPrivateKey || keyObj?.privateKey || (keyObj?.type === 'private' ? keyObj : undefined)
		const curve = options.curve || keyObj?.curve || (pub?.algorithm as any)?.namedCurve || (priv?.algorithm as any)?.namedCurve
		return new CECDHEncryptionProvider({
			recipientPublicKey: pub,
			recipientPrivateKey: priv,
			curve,
			kid: options.kid || options.keyId,
			keys: options.keys,
			activeKid: options.activeKid,
			allowedKids: options.allowedKids,
			allowedAlgorithms: options.allowedAlgorithms,
			allowInsecureKdf: options.allowInsecureKdf,
			allowUnboundAadFallback: options.allowUnboundAadFallback,
			maxAllowedIterations: options.maxAllowedIterations,
			maxSaltDerivations: options.maxSaltDerivations,
			hmacKey: options.hmacKey,
			pinningStore: options.pinningStore,
			pinEntityId: options.pinEntityId,
			pinningOptions: options.pinningOptions,
			senderSigningPrivateKey: options.senderSigningPrivateKey,
			senderVerifyPublicKey: options.senderVerifyPublicKey,
			requireSenderSignature: options.requireSenderSignature
		})
	}

	if (alg === 'AES-GCM') {
		return new CWebCryptoEncryptionProvider(options.key as TKeyProvider | undefined, {
			kdf: options.kdf,
			kdfIterations: options.kdfIterations,
			kdfHash: options.kdfHash,
			kdfSalt: options.kdfSalt,
			info: options.info,
			kid: options.kid || options.keyId,
			keys: options.keys,
			activeKid: options.activeKid,
			allowedKids: options.allowedKids,
			allowedAlgorithms: options.allowedAlgorithms,
			allowInsecureKdf: options.allowInsecureKdf,
			allowUnboundAadFallback: options.allowUnboundAadFallback,
			maxAllowedIterations: options.maxAllowedIterations,
			maxSaltDerivations: options.maxSaltDerivations,
			hmacKey: options.hmacKey
		})
	}

	throw new Error(
		`[createEncryptionProvider] Unsupported algorithm: '${options.algorithm}'. ` +
		`Supported algorithms: 'AES-GCM', 'AES-CBC', 'RSA-OAEP', 'ECDH', 'NODE-CRYPTO'.`
	)
}
