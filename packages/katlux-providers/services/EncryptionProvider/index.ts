import { AEncryptionProvider } from './AEncryptionProvider'

export * from './types'
export * from './AEncryptionProvider'
export * from './CKeyManager'
export * from './keyManager'
export { toBase64 } from './cryptoUtils'
export * from './CWebCryptoEncryptionProvider'
export * from './CWebCryptoAESCBCProvider'
export * from './CRSAEncryptionProvider'
export * from './CECDHEncryptionProvider'
export * from './CNodeCryptoEncryptionProvider'
export * from './encryptionFactory'
export {
	PROVIDER_CONSTRUCTOR_OPTION_KEYS,
	ENCRYPTION_CONTEXT_KEYS,
	pickProviderOptions,
	pickEncryptionContext,
	aadToBytes,
	combineCiphertextAndTag,
	serializePlaintextToBytes,
	parseDecryptedJsonSafely,
	normalizeDecryptError,
	verifyPinnedKey,
	verifyPinnedRecipientKey,
	signAsymmetricEnvelope,
	verifyAsymmetricEnvelopeSignature,
	type IAsymmetricSecurityDefaults,
	type ISignatureEnvelopeContext
} from './encryptionHelpers'
export * from './cryptoUtils'
export * from './CSearchIndex'
export * from './CWebCryptoStreamCipher'
export * from './CKeyPinningStore'
export * from './rewriteEncryptedFilters'
export * from './reencryptDataset'
export * from './rangeBucketing'

/**
 * Universal helper that verifies whether an arbitrary object is a Katlux encrypted payload envelope.
 */
export function isEncrypted(payload: unknown): boolean {
	return AEncryptionProvider.isEncrypted(payload)
}
