import { describe, it, expect } from 'vitest'
import {
	createEncryptionStream,
	createDecryptionStream,
	encryptBlob,
	decryptBlob
} from '#providers/EncryptionProvider/CWebCryptoStreamCipher'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'

describe('CWebCryptoStreamCipher (TASK-036)', () => {
	// Helper to pipe a stream or feed chunks into a TransformStream
	async function runStream(
		inputChunks: Uint8Array[],
		transformStream: TransformStream<Uint8Array, Uint8Array>
	): Promise<Uint8Array> {
		const reader = transformStream.readable.getReader()
		const writer = transformStream.writable.getWriter()

		const writePromise = (async () => {
			for (const chunk of inputChunks) {
				await writer.write(chunk)
			}
			await writer.close()
		})().catch(() => {
			// Catch error here so writer failure doesn't trigger unhandledRejection
		})

		const outputChunks: Uint8Array[] = []
		while (true) {
			const { done, value } = await reader.read()
			if (done) break
			if (value) outputChunks.push(value)
		}

		await writePromise

		const totalLength = outputChunks.reduce((acc, c) => acc + c.length, 0)
		const out = new Uint8Array(totalLength)
		let offset = 0
		for (const c of outputChunks) {
			out.set(c, offset)
			offset += c.length
		}
		return out
	}

	// Helper to slice buffer into random slices
	function sliceIntoRandomChunks(data: Uint8Array, minSize = 1, maxSize = 1024): Uint8Array[] {
		const chunks: Uint8Array[] = []
		let offset = 0
		while (offset < data.length) {
			const size = Math.floor(Math.random() * (maxSize - minSize + 1)) + minSize
			const end = Math.min(offset + size, data.length)
			chunks.push(data.slice(offset, end))
			offset = end
		}
		return chunks
	}

	it('round-trips 0 bytes payload', async () => {
		const key = await CKeyManager.generateAESKey(256, 'AES-KW', true)
		const encStream = createEncryptionStream({ key, chunkSize: 4096 })
		const decStream = createDecryptionStream({ key })

		const encrypted = await runStream([], encStream)
		expect(encrypted.length).toBeGreaterThan(0) // Has header + final chunk auth tag (16 bytes)

		const decrypted = await runStream([encrypted], decStream)
		expect(decrypted.length).toBe(0)
	})

	it('round-trips 1 byte payload', async () => {
		const key = await CKeyManager.generateAESKey(256, 'AES-KW', true)
		const encStream = createEncryptionStream({ key, chunkSize: 4096 })
		const decStream = createDecryptionStream({ key })

		const input = new Uint8Array([42])
		const encrypted = await runStream([input], encStream)
		const decrypted = await runStream([encrypted], decStream)

		expect(decrypted).toEqual(input)
	})

	it('round-trips exactly chunkSize payload', async () => {
		const key = await CKeyManager.generateAESKey(256, 'AES-KW', true)
		const chunkSize = 4096
		const encStream = createEncryptionStream({ key, chunkSize })
		const decStream = createDecryptionStream({ key })

		const input = new Uint8Array(chunkSize)
		for (let i = 0; i < chunkSize; i++) input[i] = i % 256

		const encrypted = await runStream([input], encStream)
		const decrypted = await runStream([encrypted], decStream)

		expect(decrypted).toEqual(input)
	})

	it('round-trips chunkSize - 1 and chunkSize + 1 payloads with random slice feeds', async () => {
		const key = await CKeyManager.generateAESKey(256, 'AES-KW', true)
		const chunkSize = 4096

		for (const size of [chunkSize - 1, chunkSize + 1]) {
			const encStream = createEncryptionStream({ key, chunkSize })
			const decStream = createDecryptionStream({ key })

			const input = new Uint8Array(size)
			for (let i = 0; i < size; i++) input[i] = (i * 7) % 256

			const inputSlices = sliceIntoRandomChunks(input, 1, 512)
			const encrypted = await runStream(inputSlices, encStream)

			const encryptedSlices = sliceIntoRandomChunks(encrypted, 1, 512)
			const decrypted = await runStream(encryptedSlices, decStream)

			expect(decrypted).toEqual(input)
		}
	})

	it('round-trips large multi-megabyte payload under constant streaming', async () => {
		const key = await CKeyManager.generateAESKey(256, 'AES-KW', true)
		const chunkSize = 16384 // 16 KiB
		const encStream = createEncryptionStream({ key, chunkSize })
		const decStream = createDecryptionStream({ key })

		// 2 MB payload test (large enough to span 128+ chunks)
		const totalSize = 2 * 1024 * 1024
		const input = new Uint8Array(totalSize)
		for (let i = 0; i < totalSize; i += 4096) {
			input[i] = (i / 4096) % 256
		}

		// Feed in 32 KiB chunks
		const inputSlices: Uint8Array[] = []
		const sliceSize = 32768
		for (let i = 0; i < totalSize; i += sliceSize) {
			inputSlices.push(input.subarray(i, Math.min(i + sliceSize, totalSize)))
		}

		const encrypted = await runStream(inputSlices, encStream)
		const decrypted = await runStream([encrypted], decStream)

		expect(decrypted.length).toBe(totalSize)
		expect(decrypted[0]).toBe(input[0])
		expect(decrypted[totalSize - 1]).toBe(input[totalSize - 1])
	}, 20000)

	it('maintains bounded memory: internal buffers never exceed 2 * (chunkSize + 16)', async () => {
		const key = await CKeyManager.generateAESKey(256, 'AES-KW', true)
		const chunkSize = 8192

		const encStream = createEncryptionStream({ key, chunkSize })
		const decStream = createDecryptionStream({ key })

		const maxEncThreshold = 2 * chunkSize
		const maxDecThreshold = 2 * (chunkSize + 16)

		let encMaxObserved = 0
		let decMaxObserved = 0

		// Generate 256 KiB of data
		const input = new Uint8Array(256 * 1024)
		for (let i = 0; i < input.length; i++) input[i] = i % 256

		// Monitor encStream buffered bytes
		const writer = encStream.writable.getWriter()
		const reader = encStream.readable.getReader()

		const encryptedChunks: Uint8Array[] = []

		const writePromise = (async () => {
			// Write in variable slice sizes (from 1 byte to 32 KiB)
			let offset = 0
			while (offset < input.length) {
				const size = Math.min(Math.floor(Math.random() * 32768) + 1, input.length - offset)
				await writer.write(input.subarray(offset, offset + size))
				encMaxObserved = Math.max(encMaxObserved, encStream.getBufferedBytes())
				offset += size
			}
			await writer.close()
		})()

		while (true) {
			const { done, value } = await reader.read()
			encMaxObserved = Math.max(encMaxObserved, encStream.getBufferedBytes())
			if (done) break
			if (value) encryptedChunks.push(value)
		}
		await writePromise

		expect(encMaxObserved).toBeLessThanOrEqual(maxEncThreshold)

		// Monitor decStream buffered bytes
		const decWriter = decStream.writable.getWriter()
		const decReader = decStream.readable.getReader()

		const decryptedChunks: Uint8Array[] = []

		const decWritePromise = (async () => {
			for (const chunk of encryptedChunks) {
				// Feed into decWriter in small slices to check decryptBuffer behavior
				let offset = 0
				while (offset < chunk.length) {
					const size = Math.min(1024, chunk.length - offset)
					await decWriter.write(chunk.subarray(offset, offset + size))
					decMaxObserved = Math.max(decMaxObserved, decStream.getBufferedBytes())
					offset += size
				}
			}
			await decWriter.close()
		})()

		while (true) {
			const { done, value } = await decReader.read()
			decMaxObserved = Math.max(decMaxObserved, decStream.getBufferedBytes())
			if (done) break
			if (value) decryptedChunks.push(value)
		}
		await decWritePromise

		expect(decMaxObserved).toBeLessThanOrEqual(maxDecThreshold)
	})

	it('truncation defense: dropping final chunk fails with ERR_STREAM_TRUNCATED', async () => {
		const key = await CKeyManager.generateAESKey(256, 'AES-KW', true)
		const chunkSize = 4096
		const encStream = createEncryptionStream({ key, chunkSize })

		// Generate 2 chunks of data
		const input = new Uint8Array(chunkSize * 2)
		const encrypted = await runStream([input], encStream)

		// Ciphertext layout: Header + Chunk 0 (chunkSize + 16) + Chunk 1 (final: chunkSize + 16)
		// Cut off Chunk 1 entirely, presenting only Header + Chunk 0
		const truncated = encrypted.slice(0, encrypted.length - (chunkSize + 16))

		const decStream = createDecryptionStream({ key })
		await expect(runStream([truncated], decStream)).rejects.toThrow('ERR_STREAM_TRUNCATED')
	})

	it('truncation defense: cutting stream mid-chunk fails with ERR_STREAM_TRUNCATED', async () => {
		const key = await CKeyManager.generateAESKey(256, 'AES-KW', true)
		const chunkSize = 4096
		const encStream = createEncryptionStream({ key, chunkSize })

		const input = new Uint8Array(chunkSize * 2)
		const encrypted = await runStream([input], encStream)

		// Truncate halfway through the first chunk
		const truncated = encrypted.slice(0, 100)

		const decStream = createDecryptionStream({ key })
		await expect(runStream([truncated], decStream)).rejects.toThrow('ERR_STREAM_TRUNCATED')
	})

	it('extension defense: appending valid chunk from another stream fails with ERR_STREAM_AUTH_FAILED', async () => {
		const key = await CKeyManager.generateAESKey(256, 'AES-KW', true)
		const chunkSize = 4096

		const encStream1 = createEncryptionStream({ key, chunkSize })
		const encStream2 = createEncryptionStream({ key, chunkSize })

		const encrypted1 = await runStream([new Uint8Array(chunkSize)], encStream1)
		const encrypted2 = await runStream([new Uint8Array(chunkSize)], encStream2)

		// Header length is encrypted2.length - (chunkSize + 16)
		const headerLen = encrypted2.length - (chunkSize + 16)
		const chunkFromStream2 = encrypted2.slice(headerLen)

		// Append valid chunk from stream 2 to stream 1
		const extended = new Uint8Array(encrypted1.length + chunkFromStream2.length)
		extended.set(encrypted1, 0)
		extended.set(chunkFromStream2, encrypted1.length)

		const decStream = createDecryptionStream({ key })
		await expect(runStream([extended], decStream)).rejects.toThrow('ERR_STREAM_AUTH_FAILED')
	})

	it('tamper defense: modifying any byte in chunk or header fails with ERR_STREAM_AUTH_FAILED', async () => {
		const key = await CKeyManager.generateAESKey(256, 'AES-KW', true)
		const chunkSize = 4096
		const encStream = createEncryptionStream({ key, chunkSize })

		const input = new Uint8Array(chunkSize * 2)
		const encrypted = await runStream([input], encStream)

		// Tamper with header byte (e.g. at offset 15 in nonce prefix)
		const tamperedHeader = new Uint8Array(encrypted)
		tamperedHeader[15] ^= 0xff
		await expect(runStream([tamperedHeader], createDecryptionStream({ key }))).rejects.toThrow(
			'ERR_STREAM_AUTH_FAILED'
		)

		// Tamper with ciphertext byte in chunk 0 (offset 100 is within chunk 0)
		const tamperedChunk = new Uint8Array(encrypted)
		tamperedChunk[100] ^= 0x01
		await expect(runStream([tamperedChunk], createDecryptionStream({ key }))).rejects.toThrow(
			'ERR_STREAM_AUTH_FAILED'
		)
	})

	it('reorder defense: swapping two chunks fails with ERR_STREAM_AUTH_FAILED', async () => {
		const key = await CKeyManager.generateAESKey(256, 'AES-KW', true)
		const chunkSize = 4096
		const encStream = createEncryptionStream({ key, chunkSize })

		// Plaintext spanning 3 chunks
		const input = new Uint8Array(chunkSize * 2 + 500)
		const encrypted = await runStream([input], encStream)

		// Header length = 22 + 0 + 2 + 40 = 64 bytes
		// Chunk 0: 64 .. 64 + 4096 + 16 (4176)
		// Chunk 1: 4176 .. 4176 + 4096 + 16 (8288)
		// Chunk 2 (final): 8288 .. 8288 + 500 + 16 (8804)
		const headerLen = encrypted.length - (chunkSize + 16) - (chunkSize + 16) - (500 + 16)
		const chunk0 = encrypted.slice(headerLen, headerLen + chunkSize + 16)
		const chunk1 = encrypted.slice(headerLen + chunkSize + 16, headerLen + 2 * (chunkSize + 16))
		const chunk2 = encrypted.slice(headerLen + 2 * (chunkSize + 16))

		// Swap chunk0 and chunk1
		const swapped = new Uint8Array(encrypted.length)
		swapped.set(encrypted.slice(0, headerLen), 0)
		swapped.set(chunk1, headerLen)
		swapped.set(chunk0, headerLen + chunk1.length)
		swapped.set(chunk2, headerLen + chunk1.length + chunk0.length)

		const decStream = createDecryptionStream({ key })
		await expect(runStream([swapped], decStream)).rejects.toThrow('ERR_STREAM_AUTH_FAILED')
	})

	it('guarantees nonce uniqueness: encrypting identical input twice yields different headers and nonces', async () => {
		const key = await CKeyManager.generateAESKey(256, 'AES-KW', true)
		const input = new Uint8Array([1, 2, 3, 4, 5])

		const encStream1 = createEncryptionStream({ key })
		const encStream2 = createEncryptionStream({ key })

		const encrypted1 = await runStream([input], encStream1)
		const encrypted2 = await runStream([input], encStream2)

		expect(encrypted1).not.toEqual(encrypted2)

		// Extract nonce prefixes (bytes 14..20)
		const nonce1 = encrypted1.slice(14, 21)
		const nonce2 = encrypted2.slice(14, 21)
		expect(nonce1).not.toEqual(nonce2)
	})

	it('supports key rotation via keyring and kid', async () => {
		const keyV1 = await CKeyManager.generateAESKey(256, 'AES-KW', true)
		const keyV2 = await CKeyManager.generateAESKey(256, 'AES-KW', true)

		const keyring = {
			v1: keyV1,
			v2: keyV2
		}

		// Encrypt with kid: "v2"
		const encStream = createEncryptionStream({ key: keyV2, kid: 'v2' })
		const input = new TextEncoder().encode('Payload encrypted with key v2')
		const encrypted = await runStream([input], encStream)

		// Decrypt using keyring
		const decStream = createDecryptionStream({ keyring })
		const decrypted = await runStream([encrypted], decStream)

		expect(new TextDecoder().decode(decrypted)).toBe('Payload encrypted with key v2')

		// Fails if keyring does not have the key
		const emptyKeyringDecStream = createDecryptionStream({ keyring: { v1: keyV1 } })
		await expect(runStream([encrypted], emptyKeyringDecStream)).rejects.toThrow('ERR_STREAM_UNSUPPORTED')
	})

	it('supports encryptBlob and decryptBlob helpers', async () => {
		const key = await CKeyManager.generateAESKey(256, 'AES-KW', true)
		const content = 'Test blob payload for streaming encryption helpers'
		const originalBlob = new Blob([content], { type: 'text/plain' })

		const encryptedBlob = await encryptBlob(originalBlob, { key })
		expect(encryptedBlob.size).toBeGreaterThan(originalBlob.size)

		const decryptedBlob = await decryptBlob(encryptedBlob, { key }, 'text/plain')
		const text = await decryptedBlob.text()

		expect(text).toBe(content)
		expect(decryptedBlob.type).toBe('text/plain')
	})

	it('rejects unsupported magic or invalid chunk sizes with ERR_STREAM_UNSUPPORTED', async () => {
		const key = await CKeyManager.generateAESKey(256, 'AES-KW', true)

		// Invalid chunkSize in createEncryptionStream
		expect(() => createEncryptionStream({ key, chunkSize: 100 })).toThrow()
		expect(() => createEncryptionStream({ key, chunkSize: 10 * 1024 * 1024 })).toThrow()

		// Corrupt magic bytes in header
		const validEncrypted = await runStream([new Uint8Array([1])], createEncryptionStream({ key }))
		const badMagic = new Uint8Array(validEncrypted)
		badMagic[0] = 0x58 // Change 'K' to 'X'

		await expect(runStream([badMagic], createDecryptionStream({ key }))).rejects.toThrow(
			'ERR_STREAM_UNSUPPORTED'
		)
	})

	describe('BUG-057: passphrase vs raw base64 key handling', () => {
		it('treats unprefixed alphanumeric passphrase as human passphrase via PBKDF2', async () => {
			// Exactly 24 characters: previously would decode to 18 bytes (or if 32 chars to 24 bytes)
			// and incorrectly be imported as a raw AES-KW key if base64 valid
			const passphrase = 'MySuperSecretPassphrase1'

			const input = new TextEncoder().encode('Hello stream with alphanumeric passphrase')
			const encStream = createEncryptionStream({ key: passphrase, chunkSize: 4096 })
			const encrypted = await runStream([input], encStream)

			const decStream = createDecryptionStream({ key: passphrase })
			const decrypted = await runStream([encrypted], decStream)

			expect(new TextDecoder().decode(decrypted)).toBe('Hello stream with alphanumeric passphrase')
		})

		it('TASK-147-01: requires explicit binary/CryptoKey types for raw keys and derives 43-44 char base64-looking strings via PBKDF2', async () => {
			const rawKey = await CKeyManager.generateAESKey(256, 'AES-KW', true)
			const exported = await CKeyManager.exportAESKey(rawKey)
			const rawBytes = CKeyManager.fromBase64(exported)

			const input = new TextEncoder().encode('Hello stream with explicit raw key')
			const encStream = createEncryptionStream({ key: rawBytes, chunkSize: 4096 })
			const encrypted = await runStream([input], encStream)

			// Explicit CryptoKey and Uint8Array raw keys interoperate directly
			const decryptedWithCryptoKey = await runStream([encrypted], createDecryptionStream({ key: rawKey }))
			expect(new TextDecoder().decode(decryptedWithCryptoKey)).toBe('Hello stream with explicit raw key')

			const decryptedWithBytes = await runStream([encrypted], createDecryptionStream({ key: rawBytes }))
			expect(new TextDecoder().decode(decryptedWithBytes)).toBe('Hello stream with explicit raw key')

			// Passing the exported 44-char base64 string derives via PBKDF2 instead of raw-key guessing,
			// so it MUST NOT unwrap a stream encrypted with the raw AES key bytes
			await expect(
				runStream([encrypted], createDecryptionStream({ key: exported, kdfIterations: 1_000 }))
			).rejects.toThrow('ERR_STREAM_AUTH_FAILED')

			// Encrypting and decrypting with the 44-char string as a passphrase round-trips cleanly via PBKDF2
			const encStr = await runStream([input], createEncryptionStream({ key: exported, chunkSize: 4096, kdfIterations: 1_000 }))
			const decStr = await runStream([encStr], createDecryptionStream({ key: exported, kdfIterations: 1_000 }))
			expect(new TextDecoder().decode(decStr)).toBe('Hello stream with explicit raw key')
		})

		it('BUG-069: generates unique cryptographic salts per stream for passphrases', async () => {
			const passphrase = 'MySuperSecretPassphrase123!'
			const input = new TextEncoder().encode('Payload with unique salt per stream')

			const enc1 = await runStream([input], createEncryptionStream({ key: passphrase }))
			const enc2 = await runStream([input], createEncryptionStream({ key: passphrase }))

			// Extract salts (bytes 21..36)
			const salt1 = enc1.slice(21, 37)
			const salt2 = enc2.slice(21, 37)
			expect(salt1.length).toBe(16)
			expect(salt2.length).toBe(16)
			expect(salt1).not.toEqual(salt2)

			// Both can be decrypted with the same passphrase using their per-stream salts
			const dec1 = await runStream([enc1], createDecryptionStream({ key: passphrase }))
			const dec2 = await runStream([enc2], createDecryptionStream({ key: passphrase }))
			expect(new TextDecoder().decode(dec1)).toBe('Payload with unique salt per stream')
			expect(new TextDecoder().decode(dec2)).toBe('Payload with unique salt per stream')
		})

		it('BUG-116: supports configurable kdfIterations and enforces maxAllowedIterations on stream cipher passphrases', async () => {
			const passphrase = 'StreamKdfPassphrase123!'
			const input = new TextEncoder().encode('Stream payload with custom PBKDF2 iterations')

			const encrypted = await runStream([input], createEncryptionStream({ key: passphrase, kdfIterations: 100_000 }))
			const decrypted = await runStream([encrypted], createDecryptionStream({ key: passphrase, kdfIterations: 100_000 }))
			expect(new TextDecoder().decode(decrypted)).toBe('Stream payload with custom PBKDF2 iterations')

			// Mismatched iteration count fails to unwrap DEK
			await expect(
				runStream([encrypted], createDecryptionStream({ key: passphrase, kdfIterations: 150_000 }))
			).rejects.toThrow()

			// Exceeding maxAllowedIterations throws ERR_EXCESSIVE_KDF_ITERATIONS
			await expect(
				runStream([input], createEncryptionStream({ key: passphrase, kdfIterations: 1_500_000 }))
			).rejects.toThrow(/ERR_EXCESSIVE_KDF_ITERATIONS/)

			await expect(
				runStream([encrypted], createDecryptionStream({ key: passphrase, kdfIterations: 250_000, maxAllowedIterations: 200_000 }))
			).rejects.toThrow(/ERR_EXCESSIVE_KDF_ITERATIONS/)
		})

		it('embeds PBKDF2 iterations in v3 headers for self-describing decryption without options.kdfIterations', async () => {
			const passphrase = 'SelfDescribingStreamPassphrase!'
			const input = new TextEncoder().encode('Self-describing v3 stream payload')

			for (const customIterations of [1_000, 100_000]) {
				const encrypted = await runStream(
					[input],
					createEncryptionStream({ key: passphrase, kdfIterations: customIterations })
				)

				// Header version byte (offset 8) must be 3 and uint32 BE kdfIterations at offset 37..40
				expect(encrypted[8]).toBe(3)
				const headerView = new DataView(encrypted.buffer, encrypted.byteOffset, encrypted.byteLength)
				expect(headerView.getUint32(37, false)).toBe(customIterations)

				// Decrypt without passing kdfIterations — header value is used automatically
				const decrypted = await runStream([encrypted], createDecryptionStream({ key: passphrase }))
				expect(new TextDecoder().decode(decrypted)).toBe('Self-describing v3 stream payload')

				// Explicit options.kdfIterations continues to take precedence with zero silent fallback
				await expect(
					runStream([encrypted], createDecryptionStream({ key: passphrase, kdfIterations: customIterations + 1_000 }))
				).rejects.toThrow('ERR_STREAM_AUTH_FAILED')
			}

			// Blob helpers also round-trip self-describing non-default kdfIterations when omitted on decrypt
			const blob = new Blob(['Self-describing v3 blob payload'], { type: 'text/plain' })
			const encBlob = await encryptBlob(blob, { key: passphrase, kdfIterations: 100_000 })
			const decBlob = await decryptBlob(encBlob, { key: passphrase }, 'text/plain')
			expect(await decBlob.text()).toBe('Self-describing v3 blob payload')
		})

		it('validates header-embedded PBKDF2 iterations against floor and ceiling without silent clamping', async () => {
			const passphrase = 'HeaderBoundsPassphrase!'
			const input = new TextEncoder().encode('Header bounds check')

			const encrypted = await runStream(
				[input],
				createEncryptionStream({ key: passphrase, kdfIterations: 100_000 })
			)

			// Below-minimum tampered header iterations (0, 500, 999) throw ERR_INSUFFICIENT_KDF_ITERATIONS
			for (const low of [0, 500, 999]) {
				const tampered = new Uint8Array(encrypted)
				new DataView(tampered.buffer, tampered.byteOffset, tampered.byteLength).setUint32(37, low, false)
				await expect(
					runStream([tampered], createDecryptionStream({ key: passphrase }))
				).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
			}

			// Above-ceiling tampered header iterations throw ERR_EXCESSIVE_KDF_ITERATIONS
			for (const high of [1_000_001, 2_000_000]) {
				const tampered = new Uint8Array(encrypted)
				new DataView(tampered.buffer, tampered.byteOffset, tampered.byteLength).setUint32(37, high, false)
				await expect(
					runStream([tampered], createDecryptionStream({ key: passphrase }))
				).rejects.toThrow(/ERR_EXCESSIVE_KDF_ITERATIONS/)
			}

			// Custom maxAllowedIterations ceiling is enforced against header-embedded iterations
			await expect(
				runStream([encrypted], createDecryptionStream({ key: passphrase, maxAllowedIterations: 50_000 }))
			).rejects.toThrow(/ERR_EXCESSIVE_KDF_ITERATIONS/)
		})

		it('maintains v2 header backwards compatibility for raw keys and passphrases', async () => {
			// Helper to downgrade a v3 stream to a valid v2 stream (strip 4-byte kdfIterations at 37..40 and re-encrypt chunks)
			const rawKey = await CKeyManager.generateAESKey(256, 'AES-KW', true)
			const dek = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])
			const wrappedDekB64 = await CKeyManager.wrapKey(dek, rawKey)
			const wrappedDek = CKeyManager.fromBase64(wrappedDekB64)
			const noncePrefix = crypto.getRandomValues(new Uint8Array(7))
			const salt = crypto.getRandomValues(new Uint8Array(16))

			// Construct v2 header: 8 magic + 1 ver(2) + 1 alg(1) + 4 chunkSize + 7 noncePrefix + 16 salt + 1 kidLen(0) + 2 wrappedDekLen + wrappedDek
			const v2Header = new Uint8Array(40 + wrappedDek.length)
			const view = new DataView(v2Header.buffer)
			v2Header.set(new TextEncoder().encode('KTLXSTRM'), 0)
			view.setUint8(8, 2)
			view.setUint8(9, 1)
			view.setUint32(10, 4096, false)
			v2Header.set(noncePrefix, 14)
			v2Header.set(salt, 21)
			view.setUint8(37, 0)
			view.setUint16(38, wrappedDek.length, false)
			v2Header.set(wrappedDek, 40)

			const nonce = new Uint8Array(12)
			nonce.set(noncePrefix, 0)
			new DataView(nonce.buffer).setUint32(7, 0, false)
			nonce[11] = 0x01
			const plaintext = new TextEncoder().encode('Legacy v2 stream payload')
			const ciphertext = new Uint8Array(
				await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce, additionalData: v2Header }, dek, plaintext)
			)

			const v2Stream = new Uint8Array(v2Header.length + ciphertext.length)
			v2Stream.set(v2Header, 0)
			v2Stream.set(ciphertext, v2Header.length)

			const decrypted = await runStream([v2Stream], createDecryptionStream({ key: rawKey }))
			expect(new TextDecoder().decode(decrypted)).toBe('Legacy v2 stream payload')
		})
	})
})
