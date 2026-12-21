import type { TKeyProvider } from './envelope'
import type { IKeyPair } from './keyring'

export interface IStreamEncryptionOptions {
	/**
	 * Wrapping key: AES-GCM, AES-KW, or RSA-OAEP CryptoKey, raw key bytes (`Uint8Array`/`ArrayBuffer`),
	 * passphrase `string` (always derived via PBKDF2), or keyProvider function.
	 * Used to wrap the per-stream DEK. The caller's key may stay non-extractable.
	 */
	key: CryptoKey | TKeyProvider
	/**
	 * Optional Key Identifier (KID) to embed in the stream header (max 255 bytes UTF-8).
	 */
	kid?: string
	/**
	 * Plaintext chunk size in bytes. Default: 65536 (64 KiB).
	 * Allowed range: 4096 (4 KiB) to 4194304 (4 MiB).
	 */
	chunkSize?: number
	/**
	 * PBKDF2 iteration count when `key` is a human passphrase. Default: DEFAULT_PBKDF2_ITERATIONS (600,000).
	 */
	kdfIterations?: number
	/**
	 * Maximum allowed PBKDF2 iteration count ceiling. Default: DEFAULT_MAX_ALLOWED_ITERATIONS (1,000,000).
	 */
	maxAllowedIterations?: number
}

export interface IStreamDecryptionOptions {
	/**
	 * Single unwrap key (`CryptoKey`, raw key bytes `Uint8Array`/`ArrayBuffer`, passphrase `string` derived via PBKDF2, or `TKeyProvider`) to unwrap the per-stream DEK.
	 */
	key?: CryptoKey | TKeyProvider
	/**
	 * Keyring dictionary mapping kid to CryptoKey or key provider functions.
	 */
	keyring?: Record<string, TKeyProvider | IKeyPair>
	/**
	 * Alias for keyring to maintain consistency with IProviderEncryptionOptions.
	 */
	keys?: Record<string, TKeyProvider | IKeyPair>
	/**
	 * PBKDF2 iteration count when `key` or keyring entry is a human passphrase.
	 * When omitted on decryption, v3 stream headers use the header-embedded iteration count;
	 * v1/v2 streams default to DEFAULT_PBKDF2_ITERATIONS (600,000).
	 */
	kdfIterations?: number
	/**
	 * Maximum allowed PBKDF2 iteration count ceiling. Default: DEFAULT_MAX_ALLOWED_ITERATIONS (1,000,000).
	 */
	maxAllowedIterations?: number
}

export interface IStreamWithBufferMetric<I, O> extends TransformStream<I, O> {
	/**
	 * Returns the current number of uncommitted bytes buffered inside the transformer.
	 */
	getBufferedBytes(): number
}

export interface IParsedStreamHeader {
	headerBytes: Uint8Array
	headerLength: number
	version: number
	algorithm: number
	chunkSize: number
	noncePrefix: Uint8Array
	kid?: string
	wrappedDek: Uint8Array
	salt: Uint8Array
	/**
	 * PBKDF2 iteration count embedded in v3+ headers (0 when non-PBKDF2 key wrapping was used; undefined for v1/v2).
	 */
	kdfIterations?: number
}

