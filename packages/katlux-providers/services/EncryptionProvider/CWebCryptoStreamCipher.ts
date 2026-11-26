/**
 * Web Streams Chunked AEAD Encryption & Decryption for Large Payloads.
 * Implements the STREAM construction (AES-GCM with 96-bit nonces, wrapped per-stream DEK,
 * and authenticated header binding). Zero new external dependencies.
 */

import {
	getSubtleCrypto,
	getRandomValues,
	textEncoder,
	textDecoder,
	assertValidKdfSalt,
	resolveAndValidatePbkdf2Iterations,
	assertValidKeyMaterial,
	isCryptoKeyLike,
	isBinaryKeyMaterial,
	toKeyUint8Array,
	isForbiddenKeyringKid,
	lookupKeyringEntry
} from './cryptoUtils'
import { CKeyManager } from './CKeyManager'
import type { TKeyProvider, IKeyPair } from './types'

export interface IStreamEncryptionOptions {
	/**
	 * Wrapping key: AES-GCM, AES-KW, or RSA-OAEP CryptoKey (or raw key / keyProvider function).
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
	 * Single unwrap key (CryptoKey or TKeyProvider) to unwrap the per-stream DEK.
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
	 * PBKDF2 iteration count when `key` or keyring entry is a human passphrase. Default: DEFAULT_PBKDF2_ITERATIONS (600,000).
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

/** Header magic identifier: ASCII 'KTLXSTRM' */
const STREAM_MAGIC = 'KTLXSTRM'
const STREAM_VERSION = 2
const STREAM_ALGORITHM = 1 // AES-256-GCM
const DEFAULT_CHUNK_SIZE = 65536 // 64 KiB
const MIN_CHUNK_SIZE = 4096 // 4 KiB
const MAX_CHUNK_SIZE = 4194304 // 4 MiB
const TAG_LENGTH_BYTES = 16

/**
 * Checks whether a string is a valid base64-encoded 256-bit (32-byte) key.
 */
function isBase64Key256(str: string): boolean {
	const trimmed = str.trim()
	if (trimmed.length !== 43 && trimmed.length !== 44) return false
	if (!/^[A-Za-z0-9+/_-]+=*$/.test(trimmed)) return false
	try {
		const bytes = CKeyManager.fromBase64(trimmed)
		return bytes.length === 32
	} catch {
		return false
	}
}

/**
 * Resolves a key or keyProvider into a CryptoKey for wrapping/unwrapping.
 */
async function resolveWrappingKey(
	keyProvider: CryptoKey | TKeyProvider,
	name: string = 'key',
	salt?: Uint8Array,
	kdfIterations?: number,
	maxAllowedIterations?: number
): Promise<CryptoKey> {
	if (!keyProvider) {
		throw new Error(`[CWebCryptoStreamCipher] ${name} is required.`)
	}
	assertValidKeyMaterial(keyProvider, {
		context: 'CWebCryptoStreamCipher',
		allowFunction: true,
		allowCryptoKey: true,
		paramName: name,
		emptyMessage: `[CWebCryptoStreamCipher] ${name} is required.`
	})
	const resolved: unknown = typeof keyProvider === 'function' ? await (keyProvider as () => unknown)() : keyProvider
	assertValidKeyMaterial(resolved, {
		context: 'CWebCryptoStreamCipher',
		allowFunction: false,
		allowCryptoKey: true,
		paramName: name,
		emptyMessage: `[CWebCryptoStreamCipher] ${name} is required.`
	})
	if (isCryptoKeyLike(resolved)) {
		return resolved
	}
	if (typeof resolved === 'string') {
		const trimmed = resolved.trim()
		if (trimmed.startsWith('base64:')) {
			return await CKeyManager.importAESKey(trimmed.slice(7), 'AES-KW', false)
		}
		if (isBase64Key256(trimmed)) {
			return await CKeyManager.importAESKey(trimmed, 'AES-KW', false)
		}
		// Treat unprefixed non-base64 strings as human passphrases and derive 256-bit AES-KW key via PBKDF2
		const iterations = resolveAndValidatePbkdf2Iterations({
			optionsIterations: kdfIterations,
			optionsMaxAllowed: maxAllowedIterations,
			context: '[CWebCryptoStreamCipher]'
		})
		if (salt !== undefined) {
			assertValidKdfSalt('pbkdf2', salt, '[CWebCryptoStreamCipher]')
		}

		const subtle = getSubtleCrypto()
		const phraseBytes = textEncoder.encode(resolved)
		let baseKey: CryptoKey
		try {
			baseKey = await subtle.importKey('raw', phraseBytes, 'PBKDF2', false, ['deriveKey'])
		} finally {
			phraseBytes.fill(0)
		}
		const effectiveSalt = salt || getRandomValues(new Uint8Array(16))
		return await subtle.deriveKey(
			{
				name: 'PBKDF2',
				salt: effectiveSalt as BufferSource,
				iterations,
				hash: 'SHA-256'
			},
			baseKey,
			{ name: 'AES-KW', length: 256 },
			false,
			['wrapKey', 'unwrapKey']
		)
	}
	if (isBinaryKeyMaterial(resolved)) {
		const b64 = CKeyManager.toBase64(toKeyUint8Array(resolved))
		return await CKeyManager.importAESKey(b64, 'AES-KW', false)
	}
	throw new Error(
		`[CWebCryptoStreamCipher] Invalid ${name} provided. Expected CryptoKey, Uint8Array, ArrayBuffer, string, or keyProvider.`
	)
}

/**
 * Serializes the stream header into binary bytes.
 */
function serializeHeader(
	chunkSize: number,
	noncePrefix: Uint8Array,
	kid: string | undefined,
	wrappedDek: Uint8Array,
	salt: Uint8Array
): Uint8Array {
	const magicBytes = textEncoder.encode(STREAM_MAGIC)
	const kidBytes = kid ? textEncoder.encode(kid) : new Uint8Array(0)
	if (kidBytes.length > 255) {
		throw new Error('[CWebCryptoStreamCipher] kid length exceeds 255 bytes.')
	}

	const kidLength = kidBytes.length
	const wrappedDekLength = wrappedDek.length
	if (wrappedDekLength > 65535) {
		throw new Error('[CWebCryptoStreamCipher] Wrapped DEK exceeds maximum length of 65535 bytes.')
	}

	const totalLength = 8 + 1 + 1 + 4 + 7 + 16 + 1 + kidLength + 2 + wrappedDekLength
	const header = new Uint8Array(totalLength)
	const view = new DataView(header.buffer, header.byteOffset, header.byteLength)

	header.set(magicBytes, 0)
	view.setUint8(8, STREAM_VERSION)
	view.setUint8(9, STREAM_ALGORITHM)
	view.setUint32(10, chunkSize, false)
	header.set(noncePrefix, 14)
	header.set(salt, 21)
	view.setUint8(37, kidLength)
	if (kidLength > 0) {
		header.set(kidBytes, 38)
	}
	const offsetAfterKid = 38 + kidLength
	view.setUint16(offsetAfterKid, wrappedDekLength, false)
	header.set(wrappedDek, offsetAfterKid + 2)

	return header
}

/**
 * Parses and validates the stream header from accumulated buffer.
 */
function parseHeader(buffer: Uint8Array): {
	headerBytes: Uint8Array
	headerLength: number
	version: number
	algorithm: number
	chunkSize: number
	noncePrefix: Uint8Array
	kid?: string
	wrappedDek: Uint8Array
	salt: Uint8Array
} | null {
	if (buffer.length < 22) return null

	// Validate magic
	const magic = textDecoder.decode(buffer.slice(0, 8))
	if (magic !== STREAM_MAGIC) {
		throw new Error('ERR_STREAM_UNSUPPORTED')
	}
	const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength)
	const version = view.getUint8(8)
	if (version !== 1 && version !== 2) {
		throw new Error('ERR_STREAM_UNSUPPORTED')
	}
	const algorithm = view.getUint8(9)
	if (algorithm !== STREAM_ALGORITHM) {
		throw new Error('ERR_STREAM_UNSUPPORTED')
	}
	const chunkSize = view.getUint32(10, false)
	if (chunkSize < MIN_CHUNK_SIZE || chunkSize > MAX_CHUNK_SIZE) {
		throw new Error('ERR_STREAM_UNSUPPORTED')
	}
	const noncePrefix = buffer.slice(14, 21)

	if (version === 2) {
		if (buffer.length < 38) return null
		const salt = buffer.slice(21, 37)
		const kidLength = buffer[37]
		if (buffer.length < 38 + kidLength + 2) return null
		const wrappedDekLength = view.getUint16(38 + kidLength, false)
		const totalHeaderLength = 38 + kidLength + 2 + wrappedDekLength
		if (buffer.length < totalHeaderLength) return null

		let kid: string | undefined
		if (kidLength > 0) {
			kid = textDecoder.decode(buffer.slice(38, 38 + kidLength))
		}
		const offsetAfterKid = 38 + kidLength
		const wrappedDek = buffer.slice(offsetAfterKid + 2, offsetAfterKid + 2 + wrappedDekLength)
		const headerBytes = buffer.slice(0, totalHeaderLength)

		return {
			headerBytes,
			headerLength: totalHeaderLength,
			version,
			algorithm,
			chunkSize,
			noncePrefix,
			kid,
			wrappedDek,
			salt
		}
	}

	// Legacy v1 header layout (without salt field)
	const kidLength = buffer[21]
	if (buffer.length < 22 + kidLength + 2) return null
	const wrappedDekLength = view.getUint16(22 + kidLength, false)
	const totalHeaderLength = 22 + kidLength + 2 + wrappedDekLength
	if (buffer.length < totalHeaderLength) return null

	let kid: string | undefined
	if (kidLength > 0) {
		kid = textDecoder.decode(buffer.slice(22, 22 + kidLength))
	}
	const offsetAfterKid = 22 + kidLength
	const wrappedDek = buffer.slice(offsetAfterKid + 2, offsetAfterKid + 2 + wrappedDekLength)
	const headerBytes = buffer.slice(0, totalHeaderLength)
	const salt = textEncoder.encode('katlux:stream-cipher:kdf-salt')

	return {
		headerBytes,
		headerLength: totalHeaderLength,
		version,
		algorithm,
		chunkSize,
		noncePrefix,
		kid,
		wrappedDek,
		salt
	}
}

/**
 * Builds a 96-bit (12-byte) AES-GCM nonce:
 * noncePrefix (7 bytes) ‖ chunkCounter (uint32 BE, 4 bytes) ‖ finalFlag (1 byte)
 */
function computeNonce(noncePrefix: Uint8Array, counter: number, finalFlag: boolean): Uint8Array {
	if (counter > 0xffffffff) {
		throw new Error('ERR_STREAM_TOO_LARGE')
	}
	const nonce = new Uint8Array(12)
	nonce.set(noncePrefix, 0)
	const view = new DataView(nonce.buffer, nonce.byteOffset, nonce.byteLength)
	view.setUint32(7, counter, false)
	view.setUint8(11, finalFlag ? 0x01 : 0x00)
	return nonce
}

/**
 * Creates an encryption TransformStream for chunked AEAD streaming encryption.
 */
export function createEncryptionStream(
	options: IStreamEncryptionOptions
): IStreamWithBufferMetric<Uint8Array, Uint8Array> {
	const subtle = getSubtleCrypto()
	const chunkSize = options.chunkSize || DEFAULT_CHUNK_SIZE
	if (chunkSize < MIN_CHUNK_SIZE || chunkSize > MAX_CHUNK_SIZE) {
		throw new Error(
			`[CWebCryptoStreamCipher] chunkSize must be between ${MIN_CHUNK_SIZE} (4 KiB) and ${MAX_CHUNK_SIZE} (4 MiB).`
		)
	}

	let dek: CryptoKey | null = null
	let headerBytes: Uint8Array | null = null
	let noncePrefix: Uint8Array | null = null
	let chunkCounter = 0
	let headerEmitted = false

	// Internal bounded buffers
	let pendingBuffers: Uint8Array[] = []
	let pendingBytes = 0
	let heldChunk: Uint8Array | null = null

	const getBufferedBytes = (): number => {
		return pendingBytes + (heldChunk ? heldChunk.length : 0)
	}

	/**
	 * Initializes the per-stream DEK and builds the stream header.
	 */
	const initialize = async () => {
		if (headerBytes) return
		const salt = getRandomValues(new Uint8Array(16))
		const wrappingKey = await resolveWrappingKey(
			options.key,
			'options.key',
			salt,
			options.kdfIterations,
			options.maxAllowedIterations
		)

		// 1. Generate fresh 256-bit DEK, extractable only for wrapping
		dek = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])

		// 2. Wrap DEK with caller's key
		const wrappedDekB64 = await CKeyManager.wrapKey(dek, wrappingKey)
		const wrappedDekBytes = CKeyManager.fromBase64(wrappedDekB64)

		// 3. Generate 7-byte random nonce prefix
		noncePrefix = getRandomValues(new Uint8Array(7))

		// 4. Serialize header
		headerBytes = serializeHeader(chunkSize, noncePrefix, options.kid, wrappedDekBytes, salt)
	}

	/**
	 * Encrypts a single plaintext block using AES-GCM and the full header as AAD.
	 */
	const encryptBlock = async (plaintext: Uint8Array, isFinal: boolean): Promise<Uint8Array> => {
		if (chunkCounter > 0xffffffff) {
			throw new Error('ERR_STREAM_TOO_LARGE')
		}
		const nonce = computeNonce(noncePrefix!, chunkCounter, isFinal)
		const ciphertext = await subtle.encrypt(
			{
				name: 'AES-GCM',
				iv: nonce as BufferSource,
				additionalData: headerBytes! as BufferSource
			},
			dek!,
			plaintext as BufferSource
		)
		chunkCounter++
		return new Uint8Array(ciphertext)
	}

	/**
	 * Extracts up to count bytes from pendingBuffers, removing them from the queue.
	 */
	const takePendingBytes = (count: number): Uint8Array => {
		const out = new Uint8Array(count)
		let offset = 0
		while (offset < count && pendingBuffers.length > 0) {
			const head = pendingBuffers[0]
			const remaining = count - offset
			if (head.length <= remaining) {
				out.set(head, offset)
				offset += head.length
				pendingBuffers.shift()
			} else {
				out.set(head.subarray(0, remaining), offset)
				pendingBuffers[0] = head.subarray(remaining)
				offset += remaining
			}
		}
		pendingBytes -= count
		return out
	}

	const transformStream = new TransformStream<Uint8Array, Uint8Array>({
		async start() {
			await initialize()
		},

		async transform(chunk, controller) {
			if (!headerBytes) await initialize()

			let chunkOffset = 0
			while (chunkOffset < chunk.length) {
				// Feed incoming slice in increments of at most chunkSize to guarantee strict memory bounds
				const take = Math.min(chunkSize, chunk.length - chunkOffset)
				const slice = chunk.subarray(chunkOffset, chunkOffset + take)
				chunkOffset += take

				pendingBuffers.push(slice)
				pendingBytes += slice.length

				// If heldChunk is empty and we have accumulated at least chunkSize, populate heldChunk
				if (heldChunk === null && pendingBytes >= chunkSize) {
					heldChunk = takePendingBytes(chunkSize)
				}

				// If heldChunk is populated and there are subsequent pendingBytes,
				// heldChunk is guaranteed to be non-final. Encrypt and emit it.
				if (heldChunk !== null && pendingBytes > 0) {
					if (!headerEmitted) {
						controller.enqueue(headerBytes!)
						headerEmitted = true
					}
					const encrypted = await encryptBlock(heldChunk, false)
					controller.enqueue(encrypted)

					if (pendingBytes >= chunkSize) {
						heldChunk = takePendingBytes(chunkSize)
					} else {
						heldChunk = null
					}
				}
			}
		},

		async flush(controller) {
			if (!headerBytes) await initialize()

			if (!headerEmitted) {
				controller.enqueue(headerBytes!)
				headerEmitted = true
			}

			let finalPlaintext: Uint8Array
			if (heldChunk !== null) {
				finalPlaintext = heldChunk
				heldChunk = null
			} else if (pendingBytes > 0) {
				finalPlaintext = takePendingBytes(pendingBytes)
			} else {
				finalPlaintext = new Uint8Array(0)
			}

			const finalCiphertext = await encryptBlock(finalPlaintext, true)
			controller.enqueue(finalCiphertext)
		}
	})

	;(transformStream as any).getBufferedBytes = getBufferedBytes
	return transformStream as IStreamWithBufferMetric<Uint8Array, Uint8Array>
}

/**
 * Creates a decryption TransformStream for chunked AEAD streaming decryption.
 */
export function createDecryptionStream(
	options: IStreamDecryptionOptions
): IStreamWithBufferMetric<Uint8Array, Uint8Array> {
	const subtle = getSubtleCrypto()
	let dek: CryptoKey | null = null
	let headerInfo: ReturnType<typeof parseHeader> | null = null
	let chunkCounter = 0
	let hasDecryptedFinalChunk = false

	// Internal buffer holding uncommitted ciphertext bytes
	let buffer: Uint8Array = new Uint8Array(0)

	const getBufferedBytes = (): number => {
		return buffer.length
	}

	const concatBuffer = (b1: Uint8Array, b2: Uint8Array): Uint8Array => {
		if (b1.length === 0) return b2
		if (b2.length === 0) return b1
		const res = new Uint8Array(b1.length + b2.length)
		res.set(b1, 0)
		res.set(b2, b1.length)
		return res
	}

	const resolveUnwrappingKey = async (kid?: string, salt?: Uint8Array): Promise<CryptoKey> => {
		const keyring = options.keyring || options.keys
		if (kid !== undefined && kid !== '' && isForbiddenKeyringKid(kid)) {
			throw new Error('ERR_STREAM_UNSUPPORTED')
		}
		if (keyring && kid) {
			const candidate = lookupKeyringEntry(keyring, kid)
			if (candidate) {
				return await resolveWrappingKey(
					candidate as any,
					`keyring[${kid}]`,
					salt,
					options.kdfIterations,
					options.maxAllowedIterations
				)
			}
			throw new Error('ERR_STREAM_UNSUPPORTED')
		}
		if (options.key) {
			return await resolveWrappingKey(
				options.key,
				'options.key',
				salt,
				options.kdfIterations,
				options.maxAllowedIterations
			)
		}
		throw new Error('ERR_STREAM_UNSUPPORTED')
	}

	const decryptBlock = async (
		ciphertext: Uint8Array,
		counter: number,
		finalFlag: boolean
	): Promise<Uint8Array> => {
		const nonce = computeNonce(headerInfo!.noncePrefix, counter, finalFlag)
		const plaintext = await subtle.decrypt(
			{
				name: 'AES-GCM',
				iv: nonce as BufferSource,
				additionalData: headerInfo!.headerBytes as BufferSource
			},
			dek!,
			ciphertext as BufferSource
		)
		return new Uint8Array(plaintext)
	}

	const transformStream = new TransformStream<Uint8Array, Uint8Array>({
		async transform(chunk, controller) {
			if (hasDecryptedFinalChunk) {
				throw new Error('ERR_STREAM_AUTH_FAILED')
			}

			buffer = concatBuffer(buffer, chunk)

			// 1. Parse header if not yet parsed
			if (!headerInfo) {
				try {
					headerInfo = parseHeader(buffer)
				} catch (err) {
					throw err
				}
				if (!headerInfo) {
					// Wait for more bytes to complete header
					return
				}

				// Header successfully parsed, slice off header from buffer
				buffer = buffer.slice(headerInfo.headerLength)

				// Unwrap DEK
				let unwrappingKey: CryptoKey
				try {
					unwrappingKey = await resolveUnwrappingKey(headerInfo.kid, headerInfo.salt)
				} catch (err: any) {
					if (
						err?.message === 'ERR_STREAM_UNSUPPORTED' ||
						err?.code === 'ERR_EXCESSIVE_KDF_ITERATIONS' ||
						err?.code === 'ERR_INSUFFICIENT_KDF_ITERATIONS' ||
						err?.code === 'ERR_MISSING_KDF_SALT'
					) {
						throw err
					}
					throw new Error('ERR_STREAM_UNSUPPORTED')
				}

				try {
					dek = await CKeyManager.unwrapKey(
						CKeyManager.toBase64(headerInfo.wrappedDek),
						unwrappingKey,
						{ name: 'AES-GCM', length: 256 }
					)
				} catch {
					throw new Error('ERR_STREAM_AUTH_FAILED')
				}
			}

			// 2. Process non-final chunks.
			// Any chunk with length > (chunkSize + 16) is guaranteed to have at least one non-final chunk
			const chunkCiphertextSize = headerInfo.chunkSize + TAG_LENGTH_BYTES
			while (buffer.length > chunkCiphertextSize) {
				const chunkToDecrypt = buffer.slice(0, chunkCiphertextSize)
				buffer = buffer.slice(chunkCiphertextSize)

				let plaintext: Uint8Array
				try {
					plaintext = await decryptBlock(chunkToDecrypt, chunkCounter, false)
				} catch {
					throw new Error('ERR_STREAM_AUTH_FAILED')
				}

				controller.enqueue(plaintext)
				chunkCounter++
				if (chunkCounter > 0xffffffff) {
					throw new Error('ERR_STREAM_TOO_LARGE')
				}
			}
		},

		async flush(controller) {
			if (hasDecryptedFinalChunk) {
				return
			}

			if (!headerInfo) {
				throw new Error('ERR_STREAM_TRUNCATED')
			}

			if (buffer.length === 0) {
				throw new Error('ERR_STREAM_TRUNCATED')
			}

			if (buffer.length < TAG_LENGTH_BYTES) {
				throw new Error('ERR_STREAM_TRUNCATED')
			}

			// The remaining buffer must be the authenticated final chunk
			const finalCiphertext = buffer
			buffer = new Uint8Array(0)

			try {
				const plaintext = await decryptBlock(finalCiphertext, chunkCounter, true)
				hasDecryptedFinalChunk = true
				controller.enqueue(plaintext)
			} catch {
				// EOF reached without a successfully authenticated final chunk
				throw new Error('ERR_STREAM_TRUNCATED')
			}
		}
	})

	;(transformStream as any).getBufferedBytes = getBufferedBytes
	return transformStream as IStreamWithBufferMetric<Uint8Array, Uint8Array>
}

/**
 * Encrypts a Blob payload using Web Streams chunked AEAD encryption.
 */
export async function encryptBlob(blob: Blob, options: IStreamEncryptionOptions): Promise<Blob> {
	const stream = blob.stream().pipeThrough(createEncryptionStream(options))
	const reader = stream.getReader()
	const chunks: Uint8Array[] = []
	while (true) {
		const { done, value } = await reader.read()
		if (done) break
		if (value) chunks.push(value)
	}
	return new Blob(chunks as any[], { type: 'application/octet-stream' })
}

/**
 * Decrypts a Blob payload using Web Streams chunked AEAD decryption.
 */
export async function decryptBlob(
	blob: Blob,
	options: IStreamDecryptionOptions,
	mimeType?: string
): Promise<Blob> {
	const stream = blob.stream().pipeThrough(createDecryptionStream(options))
	const reader = stream.getReader()
	const chunks: Uint8Array[] = []
	while (true) {
		const { done, value } = await reader.read()
		if (done) break
		if (value) chunks.push(value)
	}
	return new Blob(chunks as any[], { type: mimeType || 'application/octet-stream' })
}

export const CWebCryptoStreamCipher = {
	createEncryptionStream,
	createDecryptionStream,
	encryptBlob,
	decryptBlob
}
