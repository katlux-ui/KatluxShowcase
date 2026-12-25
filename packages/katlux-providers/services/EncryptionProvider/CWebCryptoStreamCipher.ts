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
	hasKeyringEntry,
	lookupKeyringEntry
} from './cryptoUtils'
import { CKeyManager } from './CKeyManager'
import type {
	TKeyProvider,
	IStreamEncryptionOptions,
	IStreamDecryptionOptions,
	IStreamWithBufferMetric,
	IParsedStreamHeader
} from './types'

/**
 * Static streaming AEAD cipher facade implementing the STREAM construction over Web Streams.
 */
export class CWebCryptoStreamCipher {
	/** Header magic identifier: ASCII 'KTLXSTRM' */
	private static readonly _STREAM_MAGIC = 'KTLXSTRM'
	private static readonly _STREAM_VERSION = 3
	private static readonly _STREAM_ALGORITHM = 1 // AES-256-GCM
	private static readonly _DEFAULT_CHUNK_SIZE = 65536 // 64 KiB
	private static readonly _MIN_CHUNK_SIZE = 4096 // 4 KiB
	private static readonly _MAX_CHUNK_SIZE = 4194304 // 4 MiB
	private static readonly _TAG_LENGTH_BYTES = 16

	/**
	 * Resolves a key or keyProvider into a CryptoKey for wrapping/unwrapping.
	 *
	 * Key type semantics (strict, no string-length heuristics):
	 * - `CryptoKey`: used directly.
	 * - `Uint8Array` / `ArrayBuffer` / `ArrayBufferView`: imported directly as raw AES-KW key (16, 24, or 32 bytes).
	 * - `string`: ALWAYS treated as a passphrase and stretched via PBKDF2-SHA-256 with the per-stream salt.
	 * - `function`: invoked and its resolved value validated by `assertValidKeyMaterial`.
	 */
	private static async _resolveWrappingKey(
		keyProvider: CryptoKey | TKeyProvider,
		name: string = 'key',
		salt?: Uint8Array,
		kdfIterations?: number,
		maxAllowedIterations?: number
	): Promise<{ key: CryptoKey; kdfIterations?: number }> {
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
			return { key: resolved }
		}
		if (typeof resolved === 'string') {
			// Always derive string keys via PBKDF2-SHA-256; raw keys must be supplied as explicit binary or CryptoKey types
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
			const derivedKey = await subtle.deriveKey(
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
			return { key: derivedKey, kdfIterations: iterations }
		}
		if (isBinaryKeyMaterial(resolved)) {
			const keyBytes = toKeyUint8Array(resolved)
			if (keyBytes.byteLength !== 16 && keyBytes.byteLength !== 24 && keyBytes.byteLength !== 32) {
				throw new Error(
					`[CWebCryptoStreamCipher] Invalid AES key length for ${name}: expected 16, 24, or 32 bytes (128, 192, or 256 bits), got ${keyBytes.byteLength} bytes.`
				)
			}
			const subtle = getSubtleCrypto()
			const importedKey = await subtle.importKey('raw', keyBytes as BufferSource, { name: 'AES-KW' }, false, ['wrapKey', 'unwrapKey'])
			return { key: importedKey }
		}
		throw new Error(
			`[CWebCryptoStreamCipher] ERR_INVALID_KEY_TYPE: Unsupported ${name} type. Expected CryptoKey, Uint8Array/ArrayBuffer, string, or keyProvider.`
		)
	}

	/**
	 * Serializes the stream header into binary bytes (v3 self-describing format).
	 */
	private static _serializeHeader(
		chunkSize: number,
		noncePrefix: Uint8Array,
		kid: string | undefined,
		wrappedDek: Uint8Array,
		salt: Uint8Array,
		kdfIterations?: number
	): Uint8Array {
		const magicBytes = textEncoder.encode(CWebCryptoStreamCipher._STREAM_MAGIC)
		const kidBytes = kid ? textEncoder.encode(kid) : new Uint8Array(0)
		if (kidBytes.length > 255) {
			throw new Error('[CWebCryptoStreamCipher] kid length exceeds 255 bytes.')
		}

		const kidLength = kidBytes.length
		const wrappedDekLength = wrappedDek.length
		if (wrappedDekLength > 65535) {
			throw new Error('[CWebCryptoStreamCipher] Wrapped DEK exceeds maximum length of 65535 bytes.')
		}

		const totalLength = 8 + 1 + 1 + 4 + 7 + 16 + 4 + 1 + kidLength + 2 + wrappedDekLength
		const header = new Uint8Array(totalLength)
		const view = new DataView(header.buffer, header.byteOffset, header.byteLength)

		header.set(magicBytes, 0)
		view.setUint8(8, CWebCryptoStreamCipher._STREAM_VERSION)
		view.setUint8(9, CWebCryptoStreamCipher._STREAM_ALGORITHM)
		view.setUint32(10, chunkSize, false)
		header.set(noncePrefix, 14)
		header.set(salt, 21)
		view.setUint32(37, kdfIterations ?? 0, false)
		view.setUint8(41, kidLength)
		if (kidLength > 0) {
			header.set(kidBytes, 42)
		}
		const offsetAfterKid = 42 + kidLength
		view.setUint16(offsetAfterKid, wrappedDekLength, false)
		header.set(wrappedDek, offsetAfterKid + 2)

		return header
	}

	/**
	 * Parses and validates the stream header from accumulated buffer.
	 */
	private static _parseHeader(buffer: Uint8Array): IParsedStreamHeader | null {
		if (buffer.length < 22) return null

		// Validate magic
		const magic = textDecoder.decode(buffer.slice(0, 8))
		if (magic !== CWebCryptoStreamCipher._STREAM_MAGIC) {
			throw new Error('ERR_STREAM_UNSUPPORTED')
		}
		const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength)
		const version = view.getUint8(8)
		if (version !== 1 && version !== 2 && version !== 3) {
			throw new Error('ERR_STREAM_UNSUPPORTED')
		}
		const algorithm = view.getUint8(9)
		if (algorithm !== CWebCryptoStreamCipher._STREAM_ALGORITHM) {
			throw new Error('ERR_STREAM_UNSUPPORTED')
		}
		const chunkSize = view.getUint32(10, false)
		if (chunkSize < CWebCryptoStreamCipher._MIN_CHUNK_SIZE || chunkSize > CWebCryptoStreamCipher._MAX_CHUNK_SIZE) {
			throw new Error('ERR_STREAM_UNSUPPORTED')
		}
		const noncePrefix = buffer.slice(14, 21)

		if (version === 3) {
			if (buffer.length < 42) return null
			const salt = buffer.slice(21, 37)
			const kdfIterations = view.getUint32(37, false)
			const kidLength = buffer[41]
			if (buffer.length < 42 + kidLength + 2) return null
			const wrappedDekLength = view.getUint16(42 + kidLength, false)
			const totalHeaderLength = 42 + kidLength + 2 + wrappedDekLength
			if (buffer.length < totalHeaderLength) return null

			let kid: string | undefined
			if (kidLength > 0) {
				kid = textDecoder.decode(buffer.slice(42, 42 + kidLength))
			}
			const offsetAfterKid = 42 + kidLength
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
				salt,
				kdfIterations
			}
		}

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
	private static _computeNonce(noncePrefix: Uint8Array, counter: number, finalFlag: boolean): Uint8Array {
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
	static createEncryptionStream(
		options: IStreamEncryptionOptions
	): IStreamWithBufferMetric<Uint8Array, Uint8Array> {
		const subtle = getSubtleCrypto()
		const chunkSize = options.chunkSize || CWebCryptoStreamCipher._DEFAULT_CHUNK_SIZE
		if (chunkSize < CWebCryptoStreamCipher._MIN_CHUNK_SIZE || chunkSize > CWebCryptoStreamCipher._MAX_CHUNK_SIZE) {
			throw new Error(
				`[CWebCryptoStreamCipher] chunkSize must be between ${CWebCryptoStreamCipher._MIN_CHUNK_SIZE} (4 KiB) and ${CWebCryptoStreamCipher._MAX_CHUNK_SIZE} (4 MiB).`
			)
		}

		let dek: CryptoKey | null = null
		let headerBytes: Uint8Array | null = null
		let noncePrefix: Uint8Array | null = null
		let chunkCounter = 0
		let headerEmitted = false

		// Internal bounded buffers
		const pendingBuffers: Uint8Array[] = []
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
			const { key: wrappingKey, kdfIterations } = await CWebCryptoStreamCipher._resolveWrappingKey(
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
			headerBytes = CWebCryptoStreamCipher._serializeHeader(
				chunkSize,
				noncePrefix,
				options.kid,
				wrappedDekBytes,
				salt,
				kdfIterations
			)
		}

		/**
		 * Encrypts a single plaintext block using AES-GCM and the full header as AAD.
		 */
		const encryptBlock = async (plaintext: Uint8Array, isFinal: boolean): Promise<Uint8Array> => {
			if (chunkCounter > 0xffffffff) {
				throw new Error('ERR_STREAM_TOO_LARGE')
			}
			const nonce = CWebCryptoStreamCipher._computeNonce(noncePrefix!, chunkCounter, isFinal)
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

		;(transformStream as unknown as IStreamWithBufferMetric<Uint8Array, Uint8Array>).getBufferedBytes = getBufferedBytes
		return transformStream as IStreamWithBufferMetric<Uint8Array, Uint8Array>
	}

	/**
	 * Creates a decryption TransformStream for chunked AEAD streaming decryption.
	 */
	static createDecryptionStream(
		options: IStreamDecryptionOptions
	): IStreamWithBufferMetric<Uint8Array, Uint8Array> {
		const subtle = getSubtleCrypto()
		let dek: CryptoKey | null = null
		let headerInfo: IParsedStreamHeader | null = null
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

		const resolveUnwrappingKey = async (
			kid?: string,
			salt?: Uint8Array,
			headerKdfIterations?: number
		): Promise<CryptoKey> => {
			const keyring = options.keyring || options.keys
			// Explicit caller kdfIterations always takes precedence over header-embedded value
			const effectiveKdfIterations = options.kdfIterations ?? headerKdfIterations
			if (kid !== undefined && kid !== '' && isForbiddenKeyringKid(kid)) {
				throw new Error('ERR_STREAM_UNSUPPORTED')
			}
			if (keyring && kid) {
				if (hasKeyringEntry(keyring, kid)) {
					const candidate = lookupKeyringEntry(keyring, kid)
					const resolved = await CWebCryptoStreamCipher._resolveWrappingKey(
						candidate as CryptoKey | TKeyProvider,
						`keyring[${kid}]`,
						salt,
						effectiveKdfIterations,
						options.maxAllowedIterations
					)
					return resolved.key
				}
				throw new Error('ERR_STREAM_UNSUPPORTED')
			}
			if (options.key !== undefined) {
				const resolved = await CWebCryptoStreamCipher._resolveWrappingKey(
					options.key,
					'options.key',
					salt,
					effectiveKdfIterations,
					options.maxAllowedIterations
				)
				return resolved.key
			}
			throw new Error('ERR_STREAM_UNSUPPORTED')
		}

		const decryptBlock = async (
			ciphertext: Uint8Array,
			counter: number,
			finalFlag: boolean
		): Promise<Uint8Array> => {
			const nonce = CWebCryptoStreamCipher._computeNonce(headerInfo!.noncePrefix, counter, finalFlag)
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
					headerInfo = CWebCryptoStreamCipher._parseHeader(buffer)
					if (!headerInfo) {
						// Wait for more bytes to complete header
						return
					}

					// Header successfully parsed, slice off header from buffer
					buffer = buffer.slice(headerInfo.headerLength)

					// Unwrap DEK
					let unwrappingKey: CryptoKey
					try {
						unwrappingKey = await resolveUnwrappingKey(
							headerInfo.kid,
							headerInfo.salt,
							headerInfo.kdfIterations
						)
					} catch (err: unknown) {
						const errObj = (err && typeof err === 'object') ? (err as { message?: unknown; code?: unknown }) : undefined
						if (
							errObj?.message === 'ERR_STREAM_UNSUPPORTED' ||
							errObj?.code === 'ERR_EXCESSIVE_KDF_ITERATIONS' ||
							errObj?.code === 'ERR_INSUFFICIENT_KDF_ITERATIONS' ||
							errObj?.code === 'ERR_MISSING_KDF_SALT' ||
							(typeof errObj?.message === 'string' && errObj.message.includes('ERR_INVALID_KEY_TYPE'))
						) {
							throw err
						}
						throw new Error('ERR_STREAM_UNSUPPORTED', { cause: err })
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
				const chunkCiphertextSize = headerInfo.chunkSize + CWebCryptoStreamCipher._TAG_LENGTH_BYTES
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

				if (buffer.length === 0 || buffer.length < CWebCryptoStreamCipher._TAG_LENGTH_BYTES) {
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

		;(transformStream as unknown as IStreamWithBufferMetric<Uint8Array, Uint8Array>).getBufferedBytes = getBufferedBytes
		return transformStream as IStreamWithBufferMetric<Uint8Array, Uint8Array>
	}

	/**
	 * Encrypts a Blob payload using Web Streams chunked AEAD encryption.
	 */
	static async encryptBlob(blob: Blob, options: IStreamEncryptionOptions): Promise<Blob> {
		const stream = blob.stream().pipeThrough(CWebCryptoStreamCipher.createEncryptionStream(options))
		const reader = stream.getReader()
		const chunks: Uint8Array[] = []
		while (true) {
			const { done, value } = await reader.read()
			if (done) break
			if (value) chunks.push(value)
		}
		return new Blob(chunks as BlobPart[], { type: 'application/octet-stream' })
	}

	/**
	 * Decrypts a Blob payload using Web Streams chunked AEAD decryption.
	 */
	static async decryptBlob(
		blob: Blob,
		options: IStreamDecryptionOptions,
		mimeType?: string
	): Promise<Blob> {
		const stream = blob.stream().pipeThrough(CWebCryptoStreamCipher.createDecryptionStream(options))
		const reader = stream.getReader()
		const chunks: Uint8Array[] = []
		while (true) {
			const { done, value } = await reader.read()
			if (done) break
			if (value) chunks.push(value)
		}
		return new Blob(chunks as BlobPart[], { type: mimeType || 'application/octet-stream' })
	}
}

export const createEncryptionStream = (
	options: IStreamEncryptionOptions
): IStreamWithBufferMetric<Uint8Array, Uint8Array> => CWebCryptoStreamCipher.createEncryptionStream(options)

export const createDecryptionStream = (
	options: IStreamDecryptionOptions
): IStreamWithBufferMetric<Uint8Array, Uint8Array> => CWebCryptoStreamCipher.createDecryptionStream(options)

export const encryptBlob = (
	blob: Blob,
	options: IStreamEncryptionOptions
): Promise<Blob> => CWebCryptoStreamCipher.encryptBlob(blob, options)

export const decryptBlob = (
	blob: Blob,
	options: IStreamDecryptionOptions,
	mimeType?: string
): Promise<Blob> => CWebCryptoStreamCipher.decryptBlob(blob, options, mimeType)
