import type {
	IKeyPair,
	IKDFOptions,
	IDerivedKeyResult,
	IPbkdf2DerivedKeyResult,
	IHKDFFromSecretOptions,
	IAccessGrant,
	ISignedGrant,
	IVerifyGrantOptions,
	IDomainDerivedKeys,
	IDeriveAuthAndEncryptionOptions,
	IEncryptedPayload,
	IRekeyPayloadOptions,
	IRekeyKeypairParams,
	IRekeyedKeypairResult,
	ISignedKeyResetAttestation,
	IKeyResetAttestation,
	TTrustedAuthorities,
	IVerifyAndPinOptions,
	IVerifyAndPinResult,
	IBlindIndexKeyring,
	IBlindIndexOptions,
	IParsedBlindIndexScheme,
	IAssertBlindIndexSchemeOptions,
	IVerifyRowBlindIndexSchemeOptions,
	TKeyProvider
} from './types'
import * as km from './keyManager'
import {
	encryptPayloadWithDeps,
	decryptPayloadWithDeps,
	rekeyEncryptedPayloadWithDeps,
	rekeyUserKeypairWithDeps
} from './keyManager/keyRekeying'
import type { IBlindIndexSchemeOptions } from './keyManager/keySignatures'

/**
 * Static cryptographic key lifecycle management facade.
 * Delegates calls to domain-specific submodules in `./keyManager/`.
 * Preserves 100% backward compatibility for all public static methods and signatures.
 */
export class CKeyManager {
	private static get _bidxHmacKeyCache(): Map<string, CryptoKey> {
		return km._bidxHmacKeyCache
	}

	/** Clears the in-memory memoization cache for derived blind-index HMAC CryptoKeys. */
	static clearBlindIndexKeyCache(): void {
		km.clearBlindIndexKeyCache()
	}

	/** Clears all in-memory derived key caches managed by CKeyManager (alias for logout hygiene). */
	static clearKeys(): void {
		km.clearBlindIndexKeyCache()
	}

	// ── Binary & Encoding Utilities ──────────────────────────────────────────
	static randomBytes(length: number): Uint8Array {
		return km.randomBytes(length)
	}

	static toBase64(buffer: ArrayBuffer | Uint8Array): string {
		return km.toBase64(buffer)
	}

	static fromBase64(base64: string): Uint8Array {
		return km.fromBase64(base64)
	}

	static resolveSalt(salt?: Uint8Array | ArrayBuffer | string): Uint8Array {
		return km.resolveSalt(salt)
	}

	// ── Symmetric Key Management ─────────────────────────────────────────────
	static async generateAESKey(length: 128 | 256 = 256, algorithm: 'AES-GCM' | 'AES-CBC' | 'AES-KW' = 'AES-GCM', extractable: boolean = false): Promise<CryptoKey> {
		return km.generateAESKey(length, algorithm, extractable)
	}

	static async exportAESKey(key: CryptoKey): Promise<string> {
		return km.exportAESKey(key)
	}

	static async importAESKey(base64: string, algorithm: 'AES-GCM' | 'AES-CBC' | 'AES-KW' = 'AES-GCM', extractable: boolean = false): Promise<CryptoKey> {
		return km.importAESKey(base64, algorithm, extractable)
	}

	// ── Asymmetric Key Pair Management ───────────────────────────────────────
	static async generateRSAKeyPair(bits: 2048 | 4096 = 4096, hash: 'SHA-256' | 'SHA-512' = 'SHA-256', extractable: boolean = false): Promise<IKeyPair> {
		return km.generateRSAKeyPair(bits, hash, extractable)
	}

	static async generateECDHKeyPair(curve: 'P-256' | 'P-384' | 'P-521' = 'P-256', extractable: boolean = false): Promise<IKeyPair> {
		return km.generateECDHKeyPair(curve, extractable)
	}

	static async exportPublicKey(key: CryptoKey): Promise<JsonWebKey> {
		return km.exportPublicKey(key)
	}

	static async exportPrivateKey(key: CryptoKey): Promise<JsonWebKey> {
		return km.exportPrivateKey(key)
	}

	static async importPublicKey(jwk: JsonWebKey, algorithm?: string | RsaHashedImportParams | EcKeyImportParams): Promise<CryptoKey> {
		return km.importPublicKey(jwk, algorithm)
	}

	static async importPrivateKey(jwk: JsonWebKey, algorithm?: string | RsaHashedImportParams | EcKeyImportParams, extractable: boolean = false): Promise<CryptoKey> {
		return km.importPrivateKey(jwk, algorithm, extractable)
	}

	static async importPublicKeyFromPEM(pem: string, algorithm: 'RSA-OAEP' | 'ECDH' | 'ECDSA' = 'RSA-OAEP', curve: 'P-256' | 'P-384' | 'P-521' = 'P-256', hash: 'SHA-256' | 'SHA-512' = 'SHA-256'): Promise<CryptoKey> {
		return km.importPublicKeyFromPEM(pem, algorithm, curve, hash)
	}

	static async importECDSAPublicKeyFromPEM(pem: string, curve: 'P-256' | 'P-384' | 'P-521' = 'P-256'): Promise<CryptoKey> {
		return km.importECDSAPublicKeyFromPEM(pem, curve)
	}

	static async importPrivateKeyFromPEM(pem: string, algorithm: 'RSA-OAEP' | 'ECDH' | 'ECDSA' = 'RSA-OAEP', curve: 'P-256' | 'P-384' | 'P-521' = 'P-256', hash: 'SHA-256' | 'SHA-512' = 'SHA-256', extractable: boolean = false): Promise<CryptoKey> {
		return km.importPrivateKeyFromPEM(pem, algorithm, curve, hash, extractable)
	}

	static async importECDSAPrivateKeyFromPEM(pem: string, curve: 'P-256' | 'P-384' | 'P-521' = 'P-256', extractable: boolean = false): Promise<CryptoKey> {
		return km.importECDSAPrivateKeyFromPEM(pem, curve, extractable)
	}

	static async exportPublicKeyToPEM(key: CryptoKey): Promise<string> {
		return km.exportPublicKeyToPEM(key)
	}

	static async exportPrivateKeyToPEM(key: CryptoKey): Promise<string> {
		return km.exportPrivateKeyToPEM(key)
	}

	// ── Key Wrapping & Unwrapping ────────────────────────────────────────────
	static async wrapKey(keyToWrap: CryptoKey, wrappingKey: CryptoKey, format: KeyFormat = 'raw'): Promise<string> {
		return km.wrapKey(keyToWrap, wrappingKey, format)
	}

	static async unwrapKey(wrappedBase64: string, unwrappingKey: CryptoKey, unwrappedKeyAlgorithm: Parameters<SubtleCrypto['unwrapKey']>[4] = { name: 'AES-GCM', length: 256 }, extractable: boolean = false, keyUsages: KeyUsage[] = ['encrypt', 'decrypt'], format: KeyFormat = 'raw'): Promise<CryptoKey> {
		return km.unwrapKey(wrappedBase64, unwrappingKey, unwrappedKeyAlgorithm, extractable, keyUsages, format)
	}

	static async generateAccountDataKey(length: 128 | 192 | 256 = 256, extractable: boolean = false): Promise<CryptoKey> {
		return km.generateAccountDataKey(length, extractable)
	}

	static async wrapAccountKeyForUser(adek: CryptoKey, userPublicKey: CryptoKey): Promise<string> {
		return km.wrapAccountKeyForUser(adek, userPublicKey)
	}

	static async unwrapAccountKeyForUser(wrappedKeyBase64: string, userPrivateKey: CryptoKey, unwrappedKeyAlgorithm: Parameters<SubtleCrypto['importKey']>[2] = { name: 'AES-GCM', length: 256 }, extractable: boolean = false): Promise<CryptoKey> {
		return km.unwrapAccountKeyForUser(wrappedKeyBase64, userPrivateKey, unwrappedKeyAlgorithm, extractable)
	}

	static async wrapHMACKeyForUser(hmacKey: CryptoKey, userPublicKey: CryptoKey): Promise<string> {
		return km.wrapHMACKeyForUser(hmacKey, userPublicKey)
	}

	static async unwrapHMACKeyForUser(wrappedKeyBase64: string, userPrivateKey: CryptoKey, hash: 'SHA-256' | 'SHA-384' | 'SHA-512' = 'SHA-256', extractable: boolean = false): Promise<CryptoKey> {
		return km.unwrapHMACKeyForUser(wrappedKeyBase64, userPrivateKey, hash, extractable)
	}

	static async rewrapAccountKeyForUser(wrappedKeyBase64: string, myPrivateKey: CryptoKey, recipientPublicKey: CryptoKey): Promise<string> {
		return km.rewrapAccountKeyForUser(wrappedKeyBase64, myPrivateKey, recipientPublicKey)
	}

	// ── Key Derivation Functions (PBKDF2 & HKDF) ──────────────────────────────
	static async deriveKey(passphrase: string | Uint8Array | ArrayBuffer, options: IKDFOptions & { kdf: 'pbkdf2' }): Promise<IPbkdf2DerivedKeyResult>
	static async deriveKey(passphrase: string | Uint8Array | ArrayBuffer, options: IKDFOptions & { kdf: 'hkdf' }): Promise<{ key: CryptoKey; salt: string }>
	static async deriveKey(passphrase: string | Uint8Array | ArrayBuffer, options: IKDFOptions): Promise<IDerivedKeyResult>
	static async deriveKey(passphrase: string | Uint8Array | ArrayBuffer, options: IKDFOptions): Promise<IDerivedKeyResult> {
		return km.deriveKey(passphrase, options)
	}

	static async deriveKeyFromSecret(secretKey: CryptoKey, options: IHKDFFromSecretOptions = {}): Promise<CryptoKey> {
		return km.deriveKeyFromSecret(secretKey, options)
	}

	static async deriveAuthAndEncryptionKeys(password: string | Uint8Array | ArrayBuffer, salt?: Uint8Array | ArrayBuffer | string, options: IDeriveAuthAndEncryptionOptions = {}): Promise<IDomainDerivedKeys> {
		return km.deriveAuthAndEncryptionKeys(password, salt, options)
	}

	// ── Digital Signatures, Fingerprints & Access Grants ─────────────────────
	static async generateSigningKeyPair(curve: 'P-256' | 'P-384' | 'P-521' = 'P-256', extractable: boolean = false): Promise<IKeyPair> {
		return km.generateSigningKeyPair(curve, extractable)
	}

	static async generateECDSAKeyPair(curve: 'P-256' | 'P-384' | 'P-521' = 'P-256', extractable: boolean = false): Promise<IKeyPair> {
		return km.generateECDSAKeyPair(curve, extractable)
	}

	static async getKeyFingerprint(publicKey: CryptoKey | Uint8Array | ArrayBuffer | string): Promise<string> {
		return km.getKeyFingerprint(publicKey)
	}

	static async sign(data: unknown, privateKey: CryptoKey): Promise<string> {
		return km.sign(data, privateKey)
	}

	static async verify(data: unknown, signature: string, publicKey: CryptoKey): Promise<boolean> {
		return km.verify(data, signature, publicKey)
	}

	static async deriveBlindIndexHmacKey(keyMaterial: TKeyProvider | CryptoKey | undefined, options?: { kdfIterations?: number; maxAllowedIterations?: number }): Promise<CryptoKey> {
		return km.deriveBlindIndexHmacKey(keyMaterial, options)
	}

	static async computeBlindIndex(value: unknown, hmacKey: CryptoKey, options?: IBlindIndexOptions): Promise<string> {
		return km.computeBlindIndex(value, hmacKey, options)
	}

	static async signGrant(grant: IAccessGrant, granterPrivateKey: CryptoKey, granterPublicKey?: CryptoKey): Promise<ISignedGrant> {
		return km.signGrant(grant, granterPrivateKey, granterPublicKey)
	}

	static async verifyGrant(signedGrant: ISignedGrant, granterPublicKey: CryptoKey, options?: IVerifyGrantOptions): Promise<boolean> {
		return km.verifyGrant(signedGrant, granterPublicKey, options)
	}

	// ── Passphrase Re-Keying & Asymmetric Keypair Lifecycle ─────────────────
	static async encryptPayload(data: ArrayBuffer | Uint8Array, key: CryptoKey, options?: { iv?: Uint8Array; aad?: string | Uint8Array | ArrayBuffer; kid?: string }): Promise<IEncryptedPayload> {
		return encryptPayloadWithDeps(data, key, options, CKeyManager)
	}

	static async decryptPayload(payload: IEncryptedPayload, key: CryptoKey, options?: { aad?: string | Uint8Array | ArrayBuffer }): Promise<ArrayBuffer> {
		return decryptPayloadWithDeps(payload, key, options, CKeyManager)
	}

	static async rekeyEncryptedPayload(payload: IEncryptedPayload, oldKey: CryptoKey, newKey: CryptoKey, options?: IRekeyPayloadOptions): Promise<IEncryptedPayload> {
		return rekeyEncryptedPayloadWithDeps(payload, oldKey, newKey, options, CKeyManager)
	}

	static async rekeyUserKeypair(params: IRekeyKeypairParams): Promise<IRekeyedKeypairResult> {
		return rekeyUserKeypairWithDeps(params, CKeyManager)
	}

	// ── Cryptographic Key Pinning (TOFU) & Reset Attestation Protocol ──────
	private static async resolveAuthorityCryptoKey(trustedAuthorities: TTrustedAuthorities, authorityFingerprint: string): Promise<CryptoKey | null> {
		return km.resolveAuthorityCryptoKey(trustedAuthorities, authorityFingerprint)
	}

	static async signKeyResetAttestation(attestation: Parameters<typeof km.signKeyResetAttestation>[0], authorityPrivateKey: CryptoKey, authorityPublicKey?: CryptoKey): Promise<ISignedKeyResetAttestation> {
		return km.signKeyResetAttestation(attestation, authorityPrivateKey, authorityPublicKey)
	}

	static async verifyAttestation(signedAttestation: ISignedKeyResetAttestation, trustedAuthorities: TTrustedAuthorities, options?: { clockSkewMs?: number; maxExpirationWindowMs?: number; now?: number }): Promise<IKeyResetAttestation> {
		return km.verifyAttestation(signedAttestation, trustedAuthorities, options)
	}

	static async verifyAndPinKey(entityId: string, publicKey: CryptoKey | Uint8Array | ArrayBuffer | string, options: IVerifyAndPinOptions): Promise<IVerifyAndPinResult> {
		return km.verifyAndPinKey(entityId, publicKey, options)
	}

	// ── Multi-KID Blind Index Search & Query Resolution (TASK-039) ─────────
	static validateBlindIndexKeyring(keyring: IBlindIndexKeyring): void {
		km.validateBlindIndexKeyring(keyring)
	}

	static async computeMultiBlindIndex(value: unknown, keyring: IBlindIndexKeyring, options?: IBlindIndexOptions): Promise<string[]> {
		return km.computeMultiBlindIndex(value, keyring, options)
	}

	static async computeWriteBlindIndex(value: unknown, keyring: IBlindIndexKeyring, options?: IBlindIndexOptions): Promise<string> {
		return km.computeWriteBlindIndex(value, keyring, options)
	}

	static computeBlindIndexSchemeId(options?: IBlindIndexSchemeOptions): string {
		return km.computeBlindIndexSchemeId(options)
	}

	static assertSupportedBlindIndexFraming(framing: unknown): void {
		km.assertSupportedBlindIndexFraming(framing)
	}

	static parseBlindIndexSchemeId(schemeId: unknown): IParsedBlindIndexScheme | null {
		return km.parseBlindIndexSchemeId(schemeId)
	}

	static assertValidBlindIndexSchemeId(
		schemeId: unknown,
		expectedSchemeId?: string,
		context?: IAssertBlindIndexSchemeOptions
	): IParsedBlindIndexScheme {
		return km.assertValidBlindIndexSchemeId(schemeId, expectedSchemeId, context)
	}

	static verifyRowBlindIndexScheme(
		row: unknown,
		field: string,
		options?: IVerifyRowBlindIndexSchemeOptions
	): void {
		km.verifyRowBlindIndexScheme(row, field, options)
	}
}
