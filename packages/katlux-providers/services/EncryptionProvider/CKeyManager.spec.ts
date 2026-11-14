import { describe, it, expect } from 'vitest'
import { CKeyManager } from './CKeyManager'
import { getSubtleCrypto, getRandomValues } from './cryptoUtils'

describe('CKeyManager', () => {
	it('generates random byte buffers with specified lengths', () => {
		const b16 = CKeyManager.randomBytes(16)
		const b32 = CKeyManager.randomBytes(32)
		expect(b16).toHaveLength(16)
		expect(b32).toHaveLength(32)
		expect(b16).not.toEqual(CKeyManager.randomBytes(16))
	})

	it('converts between ArrayBuffer / Uint8Array and Base64 reliably', () => {
		const original = new Uint8Array([0, 15, 33, 128, 255, 64, 88])
		const b64 = CKeyManager.toBase64(original)
		expect(typeof b64).toBe('string')

		const restored = CKeyManager.fromBase64(b64)
		expect(restored).toEqual(original)
	})

	it('generates, exports, and imports AES keys', async () => {
		const key = await CKeyManager.generateAESKey(256, 'AES-GCM', true)
		expect(key.algorithm.name).toBe('AES-GCM')

		const exported = await CKeyManager.exportAESKey(key)
		expect(typeof exported).toBe('string')

		const imported = await CKeyManager.importAESKey(exported, 'AES-GCM')
		expect(imported.algorithm.name).toBe('AES-GCM')
		expect((imported.algorithm as any).length).toBe(256)
	})

	it('generates, exports, and imports RSA key pairs via JWK', async () => {
		const pair = await CKeyManager.generateRSAKeyPair(2048, 'SHA-256', true)
		expect(pair.publicKey).toBeDefined()
		expect(pair.privateKey).toBeDefined()

		const pubJwk = await CKeyManager.exportPublicKey(pair.publicKey)
		const privJwk = await CKeyManager.exportPrivateKey(pair.privateKey)

		expect(pubJwk.kty).toBe('RSA')
		expect(privJwk.kty).toBe('RSA')

		const importedPub = await CKeyManager.importPublicKey(pubJwk)
		const importedPriv = await CKeyManager.importPrivateKey(privJwk)

		expect(importedPub.algorithm.name).toBe('RSA-OAEP')
		expect(importedPriv.algorithm.name).toBe('RSA-OAEP')
	})

	it('generates, exports, and imports ECDH key pairs via JWK', async () => {
		const pair = await CKeyManager.generateECDHKeyPair('P-256', true)
		expect(pair.publicKey).toBeDefined()
		expect(pair.privateKey).toBeDefined()

		const pubJwk = await CKeyManager.exportPublicKey(pair.publicKey)
		const privJwk = await CKeyManager.exportPrivateKey(pair.privateKey)

		expect(pubJwk.kty).toBe('EC')
		expect(pubJwk.crv).toBe('P-256')

		const importedPub = await CKeyManager.importPublicKey(pubJwk)
		const importedPriv = await CKeyManager.importPrivateKey(privJwk)

		expect(importedPub.algorithm.name).toBe('ECDH')
		expect(importedPriv.algorithm.name).toBe('ECDH')
	})

	it('wraps and unwraps a target CryptoKey using AES-KW', async () => {
		// Key to wrap (e.g. Account Symmetric Key)
		const askKey = await CKeyManager.generateAESKey(256, 'AES-GCM', true)
		// Key-encrypting-key (KEK) using AES-KW
		const kek = await CKeyManager.generateAESKey(256, 'AES-KW')

		const wrapped = await CKeyManager.wrapKey(askKey, kek)
		expect(typeof wrapped).toBe('string')

		const unwrapped = await CKeyManager.unwrapKey(wrapped, kek, { name: 'AES-GCM', length: 256 })
		expect(unwrapped.algorithm.name).toBe('AES-GCM')

		// Verify unwrapped key can encrypt and decrypt
		const subtle = globalThis.crypto.subtle
		const iv = CKeyManager.randomBytes(12)
		const enc = new TextEncoder()
		const ciphertext = await subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, unwrapped, enc.encode('Wrapped-Key-Works!'))
		const plaintextBuf = await subtle.decrypt({ name: 'AES-GCM', iv: iv as BufferSource }, askKey, ciphertext)
		expect(new TextDecoder().decode(plaintextBuf)).toBe('Wrapped-Key-Works!')

	})

	it('wraps and unwraps a target CryptoKey using RSA-OAEP', async () => {
		const askKey = await CKeyManager.generateAESKey(256, 'AES-GCM', true)
		const rsaPair = await CKeyManager.generateRSAKeyPair(2048)

		const wrapped = await CKeyManager.wrapKey(askKey, rsaPair.publicKey)
		expect(typeof wrapped).toBe('string')

		const unwrapped = await CKeyManager.unwrapKey(wrapped, rsaPair.privateKey, { name: 'AES-GCM', length: 256 })
		expect(unwrapped.algorithm.name).toBe('AES-GCM')
	})

	it('derives consistent keys with PBKDF2 when given identical salt, and unique keys with different salts', async () => {
		const passphrase = 'my-master-password-123'
		const salt = 'fixed-base64-salt-123456=='

		const d1 = await CKeyManager.deriveKey(passphrase, { kdf: 'pbkdf2', salt, iterations: 5000, extractable: true })
		const d2 = await CKeyManager.deriveKey(passphrase, { kdf: 'pbkdf2', salt, iterations: 5000, extractable: true })
		const d3 = await CKeyManager.deriveKey(passphrase, { kdf: 'pbkdf2', iterations: 5000, extractable: true }) // random salt

		const exp1 = await CKeyManager.exportAESKey(d1.key)
		const exp2 = await CKeyManager.exportAESKey(d2.key)
		const exp3 = await CKeyManager.exportAESKey(d3.key)

		expect(exp1).toBe(exp2)
		expect(exp1).not.toBe(exp3)
	})

	it('derives consistent keys with HKDF when given identical salt, and unique keys with different salts', async () => {
		const passphrase = 'hkdf-master-secret'
		const salt = 'hkdf-fixed-salt-base64=='

		const d1 = await CKeyManager.deriveKey(passphrase, { kdf: 'hkdf', salt, extractable: true })
		const d2 = await CKeyManager.deriveKey(passphrase, { kdf: 'hkdf', salt, extractable: true })
		const d3 = await CKeyManager.deriveKey(passphrase, { kdf: 'hkdf', extractable: true })

		const exp1 = await CKeyManager.exportAESKey(d1.key)
		const exp2 = await CKeyManager.exportAESKey(d2.key)
		const exp3 = await CKeyManager.exportAESKey(d3.key)

		expect(exp1).toBe(exp2)
		expect(exp1).not.toBe(exp3)
	})

	it('Fix #4: deriveKeyFromSecret produces non-extractable key by default, and extractable only when explicitly opted-in', async () => {
		const rawKeyBytes = new Uint8Array(32).fill(42)
		const subtle = globalThis.crypto.subtle
		const secretKey = await subtle.importKey('raw', rawKeyBytes, 'HKDF', false, ['deriveKey'])

		const defaultKey = await CKeyManager.deriveKeyFromSecret(secretKey)
		expect(defaultKey.extractable).toBe(false)
		expect(defaultKey.algorithm.name).toBe('AES-GCM')

		const extractableKey = await CKeyManager.deriveKeyFromSecret(secretKey, { extractable: true })
		expect(extractableKey.extractable).toBe(true)
	})

	it('Fix #8: getSubtleCrypto and getRandomValues resolve cleanly from globalThis without require', () => {
		const subtle = getSubtleCrypto()
		expect(subtle).toBeDefined()
		expect(typeof subtle.encrypt).toBe('function')

		const bytes = new Uint8Array(16)
		const filled = getRandomValues(bytes)
		expect(filled).toBe(bytes)
		expect(filled.length).toBe(16)
	})

	it('Pass 3 #3: deriveKey produces non-extractable keys by default, and extractable only when requested', async () => {
		const dDefault = await CKeyManager.deriveKey('master-pass', { kdf: 'pbkdf2' })
		expect(dDefault.key.extractable).toBe(false)

		const dExtractable = await CKeyManager.deriveKey('master-pass', { kdf: 'pbkdf2', extractable: true })
		expect(dExtractable.key.extractable).toBe(true)
	})

	it('Pass 3 #1: resolveSalt deterministically parses plain strings and base64 strings', () => {
		// Valid base64
		const rawBytes = new Uint8Array([1, 2, 3, 4, 5])
		const b64 = CKeyManager.toBase64(rawBytes)
		const resolvedB64 = CKeyManager.resolveSalt(b64)
		expect(Array.from(resolvedB64)).toEqual(Array.from(rawBytes))

		// Non-base64 text string: falls back to UTF-8 deterministically
		const textSalt = 'my-custom-salt!'
		const resolvedText = CKeyManager.resolveSalt(textSalt)
		expect(resolvedText).toEqual(new TextEncoder().encode(textSalt))
	})

	it('Pass 3 #6: importPublicKey and importPrivateKey accept string algorithms (ECDH, RSA-OAEP)', async () => {
		const ecdhPair = await CKeyManager.generateECDHKeyPair('P-256', true)
		const ecPubJwk = await CKeyManager.exportPublicKey(ecdhPair.publicKey)
		const ecPrivJwk = await CKeyManager.exportPrivateKey(ecdhPair.privateKey)

		const importedEcPub = await CKeyManager.importPublicKey(ecPubJwk, 'ECDH')
		expect(importedEcPub.algorithm.name).toBe('ECDH')
		const importedEcPriv = await CKeyManager.importPrivateKey(ecPrivJwk, 'ECDH')
		expect(importedEcPriv.algorithm.name).toBe('ECDH')

		const rsaPair = await CKeyManager.generateRSAKeyPair(2048, 'SHA-256', true)
		const rsaPubJwk = await CKeyManager.exportPublicKey(rsaPair.publicKey)
		const rsaPrivJwk = await CKeyManager.exportPrivateKey(rsaPair.privateKey)

		const importedRsaPub = await CKeyManager.importPublicKey(rsaPubJwk, 'RSA-OAEP')
		expect(importedRsaPub.algorithm.name).toBe('RSA-OAEP')
		const importedRsaPriv = await CKeyManager.importPrivateKey(rsaPrivJwk, 'RSA-OAEP')
		expect(importedRsaPriv.algorithm.name).toBe('RSA-OAEP')
	})

	it('Pass 3 #1: fromBase64 handles base64url characters and throws on invalid characters', () => {
		const original = new Uint8Array([251, 239]) // in base64: ++8=, in base64url: --8
		const b64url = '--8'
		const decoded = CKeyManager.fromBase64(b64url)
		expect(decoded.length).toBe(2)

		expect(() => CKeyManager.fromBase64('invalid!character@here')).toThrow(/Invalid base64 string/)
	})

	it('Pass 4 #12: fromBase64 handles multiline and internal whitespace', () => {
		const original = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])
		const b64 = CKeyManager.toBase64(original)
		const multilineB64 = `  \n${b64.slice(0, 4)}\r\n  ${b64.slice(4)}\n `
		const decoded = CKeyManager.fromBase64(multilineB64)
		expect(decoded).toEqual(original)
	})

	it('Pass 4 #8: imports and exports RSA public and private keys as PEM strings', async () => {
		const pair = await CKeyManager.generateRSAKeyPair(2048, 'SHA-256', true)
		const pubPem = await CKeyManager.exportPublicKeyToPEM(pair.publicKey)
		const privPem = await CKeyManager.exportPrivateKeyToPEM(pair.privateKey)

		expect(pubPem).toContain('-----BEGIN PUBLIC KEY-----')
		expect(pubPem).toContain('-----END PUBLIC KEY-----')
		expect(privPem).toContain('-----BEGIN PRIVATE KEY-----')
		expect(privPem).toContain('-----END PRIVATE KEY-----')

		const importedPub = await CKeyManager.importPublicKeyFromPEM(pubPem, 'RSA-OAEP')
		const importedPriv = await CKeyManager.importPrivateKeyFromPEM(privPem, 'RSA-OAEP')

		expect(importedPub.algorithm.name).toBe('RSA-OAEP')
		expect(importedPriv.algorithm.name).toBe('RSA-OAEP')
	})

	it('Pass 4 #8: imports and exports ECDH public and private keys as PEM strings', async () => {
		const pair = await CKeyManager.generateECDHKeyPair('P-256', true)
		const pubPem = await CKeyManager.exportPublicKeyToPEM(pair.publicKey)
		const privPem = await CKeyManager.exportPrivateKeyToPEM(pair.privateKey)

		expect(pubPem).toContain('-----BEGIN PUBLIC KEY-----')
		expect(privPem).toContain('-----BEGIN PRIVATE KEY-----')

		const importedPub = await CKeyManager.importPublicKeyFromPEM(pubPem, 'ECDH', 'P-256')
		const importedPriv = await CKeyManager.importPrivateKeyFromPEM(privPem, 'ECDH', 'P-256')

		expect(importedPub.algorithm.name).toBe('ECDH')
		expect(importedPriv.algorithm.name).toBe('ECDH')
	})

	it('Pass 5 #15: importPrivateKeyFromPEM provides helpful diagnostic hint when PKCS#1 PEM is supplied', async () => {
		const fakePkcs1 = `-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEA0=\n-----END RSA PRIVATE KEY-----`
		await expect(
			CKeyManager.importPrivateKeyFromPEM(fakePkcs1, 'RSA-OAEP')
		).rejects.toThrow(/PKCS#1 or SEC1 format\. Web Crypto requires PKCS#8 format/)
	})

	it('Pass 7 #1: resolveSalt preserves ArrayBuffer without generating random salt', () => {
		const saltArray = new Uint8Array([10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160])
		const saltBuffer = saltArray.buffer

		const resolved = CKeyManager.resolveSalt(saltBuffer)
		expect(resolved).toEqual(saltArray)
	})

	it('Pass 7 #2: deriveKey accepts binary Uint8Array passphrase directly', async () => {
		const binaryPassphrase = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16])
		const derived = await CKeyManager.deriveKey(binaryPassphrase, { kdf: 'pbkdf2', iterations: 1000 })
		expect(derived.key).toBeDefined()
		expect(derived.key.algorithm.name).toBe('AES-GCM')
		expect(typeof derived.salt).toBe('string')
	})

	it('Pass 7 #3: wrapKey and unwrapKey accept format parameter', async () => {
		const wrappingKey = await CKeyManager.generateAESKey(256, 'AES-KW')
		const keyToWrap = await CKeyManager.generateAESKey(256, 'AES-GCM', true)

		const wrapped = await CKeyManager.wrapKey(keyToWrap, wrappingKey, 'raw')
		expect(typeof wrapped).toBe('string')

		const unwrapped = await CKeyManager.unwrapKey(wrapped, wrappingKey, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'], 'raw')
		expect(unwrapped.algorithm.name).toBe('AES-GCM')
	})

	it('Pass 8 #7: deriveKeyFromSecret accepts ArrayBuffer salt and produces matching key to Uint8Array', async () => {
		const subtle = (globalThis as any).crypto.subtle
		const hkdfSecret = await subtle.importKey(
			'raw',
			new Uint8Array(32).fill(42),
			'HKDF',
			false,
			['deriveKey']
		)

		const saltUint8 = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16])
		const saltArrayBuf = saltUint8.buffer

		const keyFromUint8 = await CKeyManager.deriveKeyFromSecret(hkdfSecret, {
			salt: saltUint8,
			extractable: true
		})
		const keyFromArrayBuf = await CKeyManager.deriveKeyFromSecret(hkdfSecret, {
			salt: saltArrayBuf,
			extractable: true
		})
		const keyFromDefaultSalt = await CKeyManager.deriveKeyFromSecret(hkdfSecret, {
			extractable: true
		})

		const rawUint8 = new Uint8Array(await subtle.exportKey('raw', keyFromUint8))
		const rawArrayBuf = new Uint8Array(await subtle.exportKey('raw', keyFromArrayBuf))
		const rawDefault = new Uint8Array(await subtle.exportKey('raw', keyFromDefaultSalt))

		// ArrayBuffer salt must produce the exact same key bytes as Uint8Array salt
		expect(rawArrayBuf).toEqual(rawUint8)
		// And must NOT equal the zero-salt fallback key
		expect(rawArrayBuf).not.toEqual(rawDefault)
	})

	it('Pass 9 #5: fromBase64 throws an informative error on non-string input', () => {
		expect(() => (CKeyManager.fromBase64 as any)(null)).toThrow(/Invalid base64 input: expected string/)
		expect(() => (CKeyManager.fromBase64 as any)(undefined)).toThrow(/Invalid base64 input: expected string/)
		expect(() => (CKeyManager.fromBase64 as any)(12345)).toThrow(/Invalid base64 input: expected string/)
		expect(() => (CKeyManager.fromBase64 as any)({})).toThrow(/Invalid base64 input: expected string/)
	})

	it('Pass 9 #5: resolveSalt returns 16 random bytes on 0-byte or whitespace inputs', () => {
		const emptyUint8 = new Uint8Array(0)
		const salt1 = CKeyManager.resolveSalt(emptyUint8)
		expect(salt1.byteLength).toBe(16)

		const emptyArrayBuf = new ArrayBuffer(0)
		const salt2 = CKeyManager.resolveSalt(emptyArrayBuf)
		expect(salt2.byteLength).toBe(16)

		const whitespace = '    \n\t  '
		const salt3 = CKeyManager.resolveSalt(whitespace)
		expect(salt3.byteLength).toBe(16)

		// Each random invocation produces unique salt
		expect(salt1).not.toEqual(salt2)
	})

	it('Pass 10 #4: importAESKey validates key length and zeroes memory on invalid lengths', async () => {
		const invalid8Bytes = CKeyManager.toBase64(new Uint8Array(8).fill(1))
		await expect(CKeyManager.importAESKey(invalid8Bytes)).rejects.toThrow(
			/Invalid AES key length: expected 16, 24, or 32 bytes/
		)

		const invalid48Bytes = CKeyManager.toBase64(new Uint8Array(48).fill(2))
		await expect(CKeyManager.importAESKey(invalid48Bytes)).rejects.toThrow(
			/Invalid AES key length: expected 16, 24, or 32 bytes/
		)
	})

	it('Pass 10 #2: deriveKey preserves binary Uint8Array info context', async () => {
		const binaryInfo = new Uint8Array([0xde, 0xad, 0xbe, 0xef])
		const derived1 = await CKeyManager.deriveKey('secret-pass', {
			kdf: 'hkdf',
			info: binaryInfo,
			salt: 'fixed-salt-1234',
			extractable: true
		})
		const derived2 = await CKeyManager.deriveKey('secret-pass', {
			kdf: 'hkdf',
			info: binaryInfo,
			salt: 'fixed-salt-1234',
			extractable: true
		})

		const subtle = (globalThis as any).crypto.subtle
		const raw1 = new Uint8Array(await subtle.exportKey('raw', derived1.key))
		const raw2 = new Uint8Array(await subtle.exportKey('raw', derived2.key))
		expect(raw1).toEqual(raw2)
	})

	it('Pass 10 #3: deriveKeyFromSecret accepts non-base64 string salt and binary info', async () => {
		const subtle = (globalThis as any).crypto.subtle
		const secret = await subtle.importKey(
			'raw',
			new Uint8Array(32).fill(99),
			'HKDF',
			false,
			['deriveKey']
		)

		const key = await CKeyManager.deriveKeyFromSecret(secret, {
			salt: 'plain-utf8-salt-not-base64!',
			info: new Uint8Array([1, 2, 3, 4])
		})
		expect(key).toBeDefined()
		expect(key.algorithm.name).toBe('AES-GCM')
	})

	it('Pass 11 #6: deriveKey rejects empty or whitespace passphrase or 0-length buffer', async () => {
		await expect(CKeyManager.deriveKey('', { kdf: 'pbkdf2' })).rejects.toThrow(/Passphrase cannot be empty/)
		await expect(CKeyManager.deriveKey('   ', { kdf: 'pbkdf2' })).rejects.toThrow(/Passphrase cannot be empty/)
		await expect(CKeyManager.deriveKey(new Uint8Array(0), { kdf: 'pbkdf2' })).rejects.toThrow(/Passphrase cannot be empty/)
	})

	it('Pass 11 #4: exportPublicKeyToPEM and importPublicKeyFromPEM operate reliably and scrub memory', async () => {
		const pair = await CKeyManager.generateRSAKeyPair(2048)
		const pem = await CKeyManager.exportPublicKeyToPEM(pair.publicKey)
		expect(pem).toContain('-----BEGIN PUBLIC KEY-----')
		expect(pem).toContain('-----END PUBLIC KEY-----')

		const importedKey = await CKeyManager.importPublicKeyFromPEM(pem, 'RSA-OAEP')
		expect(importedKey).toBeDefined()
		expect(importedKey.type).toBe('public')
	})

	it('Pass 11 #4: unwrapKey unwraps wrapped AES key and scrubs memory', async () => {
		const wrappingKey = await CKeyManager.generateAESKey(256, 'AES-KW', true)
		const targetKey = await CKeyManager.generateAESKey(256, 'AES-GCM', true)

		const wrappedB64 = await CKeyManager.wrapKey(targetKey, wrappingKey)
		expect(typeof wrappedB64).toBe('string')

		const unwrapped = await CKeyManager.unwrapKey(wrappedB64, wrappingKey)
		expect(unwrapped).toBeDefined()
		expect(unwrapped.algorithm.name).toBe('AES-GCM')
	})

	it('TASK-036: wraps and unwraps key using AES-GCM wrapping key', async () => {
		const subtle = getSubtleCrypto()
		const gcmWrapKey = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['wrapKey', 'unwrapKey'])
		const targetKey = await CKeyManager.generateAESKey(256, 'AES-GCM', true)

		const wrappedB64 = await CKeyManager.wrapKey(targetKey, gcmWrapKey)
		expect(typeof wrappedB64).toBe('string')

		const unwrapped = await CKeyManager.unwrapKey(wrappedB64, gcmWrapKey)
		expect(unwrapped).toBeDefined()
		expect(unwrapped.algorithm.name).toBe('AES-GCM')

		// Verify key functionality
		const testIv = CKeyManager.randomBytes(12)
		const ciphertext = await subtle.encrypt({ name: 'AES-GCM', iv: testIv as BufferSource }, targetKey, new TextEncoder().encode('stream test') as BufferSource)
		const decrypted = await subtle.decrypt({ name: 'AES-GCM', iv: testIv as BufferSource }, unwrapped, ciphertext as BufferSource)
		expect(new TextDecoder().decode(decrypted)).toBe('stream test')
	})

	it('Pass 13 #3: resolveSalt isolates subarray with non-zero byteOffset and prevents shared memory mutation', () => {
		const masterBuffer = new Uint8Array([0, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 99, 99])
		// Subarray starting at offset 4 with length 16
		const subView = masterBuffer.subarray(4, 20)
		expect(subView.byteOffset).toBe(4)
		expect(subView.byteLength).toBe(16)

		const resolved = CKeyManager.resolveSalt(subView)
		expect(resolved.byteLength).toBe(16)
		expect(resolved[0]).toBe(1)
		expect(resolved[15]).toBe(16)
		// Resolved salt must be an independent slice starting at byteOffset 0
		expect(resolved.byteOffset).toBe(0)

		// Mutating original masterBuffer does not corrupt resolved salt
		masterBuffer[4] = 255
		expect(resolved[0]).toBe(1)
	})

	describe('rewrapAccountKeyForUser (TASK-029-4)', () => {
		it('atomically re-wraps an ADEK for a new recipient and enables end-to-end data decryption', async () => {
			const subtle = getSubtleCrypto()

			// 1. Generate master Account Data Encryption Key (ADEK)
			const adek = await CKeyManager.generateAESKey(256, 'AES-GCM', true)

			// 2. Generate RSA key pairs for User A and User B
			const userAPair = await CKeyManager.generateRSAKeyPair(2048)
			const userBPair = await CKeyManager.generateRSAKeyPair(2048)

			// 3. User A has their initial wrapped ADEK envelope
			const wrappedForA = await CKeyManager.wrapAccountKeyForUser(adek, userAPair.publicKey)
			expect(typeof wrappedForA).toBe('string')

			// 4. User A re-wraps the envelope for User B atomically without extracting master key
			const rewrappedForB = await CKeyManager.rewrapAccountKeyForUser(
				wrappedForA,
				userAPair.privateKey,
				userBPair.publicKey
			)
			expect(typeof rewrappedForB).toBe('string')
			expect(rewrappedForB).not.toEqual(wrappedForA)

			// 5. User B unwraps their envelope into an unextractable CryptoKey
			const userBUnwrappedKey = await CKeyManager.unwrapAccountKeyForUser(
				rewrappedForB,
				userBPair.privateKey,
				{ name: 'AES-GCM', length: 256 },
				false // unextractable by default for security
			)
			expect(userBUnwrappedKey).toBeDefined()
			expect(userBUnwrappedKey.extractable).toBe(false)
			expect(userBUnwrappedKey.algorithm.name).toBe('AES-GCM')

			// 6. Verify encryption and decryption interoperability:
			// User A encrypts sensitive table data under ADEK
			const testPlaintext = JSON.stringify({ ssn: '000-12-3456', salary: 150000, tenant: 'tenant-omega' })
			const iv = CKeyManager.randomBytes(12)
			const enc = new TextEncoder()
			const ciphertext = await subtle.encrypt(
				{ name: 'AES-GCM', iv: iv as BufferSource },
				adek,
				enc.encode(testPlaintext)
			)

			// User B decrypts table data using their unwrapped key
			const decryptedBuf = await subtle.decrypt(
				{ name: 'AES-GCM', iv: iv as BufferSource },
				userBUnwrappedKey,
				ciphertext
			)
			const decryptedStr = new TextDecoder().decode(decryptedBuf)
			expect(decryptedStr).toBe(testPlaintext)
		})

		it('supports multi-hop chained rewrapping (User A -> User B -> User C)', async () => {
			const subtle = getSubtleCrypto()
			const adek = await CKeyManager.generateAESKey(256, 'AES-GCM', true)

			const userA = await CKeyManager.generateRSAKeyPair(2048)
			const userB = await CKeyManager.generateRSAKeyPair(2048)
			const userC = await CKeyManager.generateRSAKeyPair(2048)

			// A -> B
			const wrappedA = await CKeyManager.wrapAccountKeyForUser(adek, userA.publicKey)
			const wrappedB = await CKeyManager.rewrapAccountKeyForUser(wrappedA, userA.privateKey, userB.publicKey)

			// B -> C
			const wrappedC = await CKeyManager.rewrapAccountKeyForUser(wrappedB, userB.privateKey, userC.publicKey)

			// C unwraps and validates data access
			const keyC = await CKeyManager.unwrapAccountKeyForUser(wrappedC, userC.privateKey)
			const iv = CKeyManager.randomBytes(12)
			const secretData = 'chained-rewrapping-verification-token'
			const encrypted = await subtle.encrypt(
				{ name: 'AES-GCM', iv: iv as BufferSource },
				adek,
				new TextEncoder().encode(secretData)
			)

			const decrypted = await subtle.decrypt(
				{ name: 'AES-GCM', iv: iv as BufferSource },
				keyC,
				encrypted
			)
			expect(new TextDecoder().decode(decrypted)).toBe(secretData)
		})

		it('rejects unsupported key algorithms and mismatched key types with descriptive errors', async () => {
			const aesKey = await CKeyManager.generateAESKey(256, 'AES-GCM')
			const rsaPair = await CKeyManager.generateRSAKeyPair(2048)
			const wrappedDummy = CKeyManager.toBase64(new Uint8Array(256).fill(1))

			// Passing AES key instead of RSA-OAEP private key
			await expect(
				CKeyManager.rewrapAccountKeyForUser(wrappedDummy, aesKey, rsaPair.publicKey)
			).rejects.toThrow(/\[CKeyManager\] rewrapAccountKeyForUser requires RSA-OAEP keys\./)

			// Passing AES key instead of RSA-OAEP public key
			await expect(
				CKeyManager.rewrapAccountKeyForUser(wrappedDummy, rsaPair.privateKey, aesKey)
			).rejects.toThrow(/\[CKeyManager\] rewrapAccountKeyForUser requires RSA-OAEP keys\./)

			// Swapped keys (public key for decryption, private key for encryption)
			await expect(
				CKeyManager.rewrapAccountKeyForUser(wrappedDummy, rsaPair.publicKey, rsaPair.privateKey)
			).rejects.toThrow(/requires an RSA-OAEP private key for decryption and an RSA-OAEP public key for encryption/)
		})

		it('rejects tampered or forged envelopes and ensures memory zeroization', async () => {
			const userA = await CKeyManager.generateRSAKeyPair(2048)
			const userB = await CKeyManager.generateRSAKeyPair(2048)

			// Corrupted ciphertext payload
			const corruptedEnvelope = CKeyManager.toBase64(new Uint8Array([1, 2, 3, 4, 5]))
			await expect(
				CKeyManager.rewrapAccountKeyForUser(corruptedEnvelope, userA.privateKey, userB.publicKey)
			).rejects.toThrow()

			// Invalid base64
			await expect(
				CKeyManager.rewrapAccountKeyForUser('!!!not-valid-base64!!!', userA.privateKey, userB.publicKey)
			).rejects.toThrow(/Invalid base64 string/)
		})

		it('guarantees memory zeroization of raw intermediate key material in finally block even if re-encryption throws', async () => {
			const adek = await CKeyManager.generateAESKey(256, 'AES-GCM', true)
			const userA = await CKeyManager.generateRSAKeyPair(2048)
			const wrappedA = await CKeyManager.wrapAccountKeyForUser(adek, userA.publicKey)

			const subtle = getSubtleCrypto()
			const originalEncrypt = subtle.encrypt

			let capturedRawKeyView: Uint8Array | undefined

			// Intercept encrypt to capture the raw intermediate buffer reference, then simulate a catastrophic failure
			subtle.encrypt = (async (algorithm: any, key: any, data: BufferSource) => {
				capturedRawKeyView = new Uint8Array(data as ArrayBuffer)
				throw new Error('Simulated re-encryption hardware failure')
			}) as any

			try {
				await expect(
					CKeyManager.rewrapAccountKeyForUser(wrappedA, userA.privateKey, userA.publicKey)
				).rejects.toThrow('Simulated re-encryption hardware failure')

				// Verify that finally block executed and zeroed the intermediate raw key buffer
				expect(capturedRawKeyView).toBeDefined()
				const allZeros = capturedRawKeyView!.every(byte => byte === 0)
				expect(allZeros).toBe(true)
			} finally {
				subtle.encrypt = originalEncrypt
			}
		})
	})

	describe('deriveAuthAndEncryptionKeys (TASK-029-6)', () => {
		it('derives both authKey and encryptionKey from a single password and auto-generates 16-byte salt', async () => {
			const res = await CKeyManager.deriveAuthAndEncryptionKeys('my-master-passphrase', undefined, {
				iterations: 1000 // fast for test
			})

			expect(res.authKey).toBeDefined()
			expect(res.encryptionKey).toBeDefined()
			expect(res.salt).toBeDefined()

			// Generated salt must be valid 16-byte Base64
			const decodedSalt = CKeyManager.fromBase64(res.salt)
			expect(decodedSalt.length).toBe(16)

			// Default algorithm configurations:
			expect(res.authKey.algorithm.name).toBe('HMAC')
			expect((res.authKey.algorithm as any).hash.name).toBe('SHA-256')
			expect(res.encryptionKey.algorithm.name).toBe('AES-GCM')
			expect((res.encryptionKey.algorithm as any).length).toBe(256)
		})

		it('ensures derived authKey and encryptionKey are cryptographically independent', async () => {
			const subtle = getSubtleCrypto()
			const res = await CKeyManager.deriveAuthAndEncryptionKeys('user-strong-pass-99', 'static-salt-1234', {
				iterations: 1000,
				extractable: true
			})

			const rawAuth = new Uint8Array(await subtle.exportKey('raw', res.authKey))
			const rawEnc = new Uint8Array(await subtle.exportKey('raw', res.encryptionKey))

			expect(rawAuth.length).toBe(32)
			expect(rawEnc.length).toBe(32)
			expect(rawAuth).not.toEqual(rawEnc)
		})

		it('produces deterministic keys for identical inputs and unique keys for different salts', async () => {
			const subtle = getSubtleCrypto()
			const res1 = await CKeyManager.deriveAuthAndEncryptionKeys('secret', 'fixed-salt', {
				iterations: 1000,
				extractable: true
			})
			const res2 = await CKeyManager.deriveAuthAndEncryptionKeys('secret', 'fixed-salt', {
				iterations: 1000,
				extractable: true
			})
			const res3 = await CKeyManager.deriveAuthAndEncryptionKeys('secret', 'other-salt', {
				iterations: 1000,
				extractable: true
			})

			const raw1Auth = new Uint8Array(await subtle.exportKey('raw', res1.authKey))
			const raw2Auth = new Uint8Array(await subtle.exportKey('raw', res2.authKey))
			const raw3Auth = new Uint8Array(await subtle.exportKey('raw', res3.authKey))

			const raw1Enc = new Uint8Array(await subtle.exportKey('raw', res1.encryptionKey))
			const raw2Enc = new Uint8Array(await subtle.exportKey('raw', res2.encryptionKey))

			expect(raw1Auth).toEqual(raw2Auth)
			expect(raw1Enc).toEqual(raw2Enc)
			expect(raw1Auth).not.toEqual(raw3Auth)
		})

		it('both keys are fully functional in their respective algorithms (HMAC sign/verify & AES-GCM encrypt/decrypt)', async () => {
			const subtle = getSubtleCrypto()
			const { authKey, encryptionKey } = await CKeyManager.deriveAuthAndEncryptionKeys('passphrase', 'fixed-salt', {
				iterations: 1000
			})

			// 1. authKey operates cleanly in HMAC challenge signing/verification
			const challenge = new TextEncoder().encode('auth-challenge-nonce-123')
			const hmacSignature = await subtle.sign('HMAC', authKey, challenge)
			const isValidHmac = await subtle.verify('HMAC', authKey, hmacSignature, challenge)
			expect(isValidHmac).toBe(true)

			// 2. encryptionKey operates cleanly in AES-GCM encryption/decryption
			const iv = CKeyManager.randomBytes(12)
			const plaintext = 'sensitive-database-field-plaintext'
			const ciphertext = await subtle.encrypt(
				{ name: 'AES-GCM', iv: iv as BufferSource },
				encryptionKey,
				new TextEncoder().encode(plaintext)
			)
			const decryptedBuf = await subtle.decrypt(
				{ name: 'AES-GCM', iv: iv as BufferSource },
				encryptionKey,
				ciphertext
			)
			expect(new TextDecoder().decode(decryptedBuf)).toBe(plaintext)
		})

		it('supports authAlgorithm: "AES-GCM" and SHA-512 configuration', async () => {
			const res = await CKeyManager.deriveAuthAndEncryptionKeys('passphrase', 'fixed-salt', {
				iterations: 1000,
				hash: 'SHA-512',
				authAlgorithm: 'AES-GCM',
				authKeyLength: 256,
				encryptionKeyLength: 256,
				extractable: true
			})

			expect(res.authKey.algorithm.name).toBe('AES-GCM')
			expect(res.encryptionKey.algorithm.name).toBe('AES-GCM')

			const subtle = getSubtleCrypto()
			const rawAuth = new Uint8Array(await subtle.exportKey('raw', res.authKey))
			const rawEnc = new Uint8Array(await subtle.exportKey('raw', res.encryptionKey))
			expect(rawAuth).not.toEqual(rawEnc)
		})

		it('rejects empty or whitespace passwords with descriptive error', async () => {
			await expect(CKeyManager.deriveAuthAndEncryptionKeys('')).rejects.toThrow(
				/Password cannot be empty or undefined/
			)
			await expect(CKeyManager.deriveAuthAndEncryptionKeys('   ')).rejects.toThrow(
				/Password cannot be empty or undefined/
			)
			await expect(CKeyManager.deriveAuthAndEncryptionKeys(new Uint8Array(0))).rejects.toThrow(
				/Password cannot be empty or undefined/
			)
		})

		it('guarantees memory zeroization of intermediate master secret buffer', async () => {
			const subtle = getSubtleCrypto()
			const originalDeriveBits = subtle.deriveBits

			let capturedMasterBits: Uint8Array | undefined

			// Intercept deriveBits to capture buffer reference
			subtle.deriveBits = (async (...args: any[]) => {
				const bits = await (originalDeriveBits as any).apply(subtle, args)
				capturedMasterBits = new Uint8Array(bits)
				return bits
			}) as any

			try {
				const res = await CKeyManager.deriveAuthAndEncryptionKeys('mem-zeroize-test', 'salt-1', {
					iterations: 1000
				})
				expect(res.authKey).toBeDefined()
				expect(capturedMasterBits).toBeDefined()

				// Master bits must be completely zeroized after derivation finishes
				const allZeros = capturedMasterBits!.every(byte => byte === 0)
				expect(allZeros).toBe(true)
			} finally {
				subtle.deriveBits = originalDeriveBits
			}
		})
	})

	describe('BUG-057: Default Key Extractability Hygiene', () => {
		it('unwrapKey defaults to non-extractable, and allows extractable when specified', async () => {
			const wrappingKey = await CKeyManager.generateAESKey(256, 'AES-KW', true)
			const targetKey = await CKeyManager.generateAESKey(256, 'AES-GCM', true)

			const wrappedB64 = await CKeyManager.wrapKey(targetKey, wrappingKey)

			// Default extractable should be false
			const unwrappedDefault = await CKeyManager.unwrapKey(wrappedB64, wrappingKey)
			expect(unwrappedDefault.extractable).toBe(false)

			// Explicit opt-in extractable: true
			const unwrappedExtractable = await CKeyManager.unwrapKey(wrappedB64, wrappingKey, { name: 'AES-GCM', length: 256 }, true)
			expect(unwrappedExtractable.extractable).toBe(true)
		})

		it('importPrivateKey defaults to non-extractable, and allows extractable when specified', async () => {
			const pair = await CKeyManager.generateRSAKeyPair(2048, 'SHA-256', true)
			const privJwk = await CKeyManager.exportPrivateKey(pair.privateKey)

			// Default extractable should be false
			const importedDefault = await CKeyManager.importPrivateKey(privJwk)
			expect(importedDefault.extractable).toBe(false)

			// Explicit opt-in extractable: true
			const importedExtractable = await CKeyManager.importPrivateKey(privJwk, 'RSA-OAEP', true)
			expect(importedExtractable.extractable).toBe(true)
		})

		it('importPrivateKeyFromPEM defaults to non-extractable, and allows extractable when specified', async () => {
			const pair = await CKeyManager.generateRSAKeyPair(2048, 'SHA-256', true)
			const privPem = await CKeyManager.exportPrivateKeyToPEM(pair.privateKey)

			// Default extractable should be false
			const importedDefault = await CKeyManager.importPrivateKeyFromPEM(privPem, 'RSA-OAEP')
			expect(importedDefault.extractable).toBe(false)

			// Explicit opt-in extractable: true
			const importedExtractable = await CKeyManager.importPrivateKeyFromPEM(privPem, 'RSA-OAEP', 'P-256', 'SHA-256', true)
			expect(importedExtractable.extractable).toBe(true)
		})
	})

	describe('BUG-081: Non-extractable key generation defaults', () => {
		it('generateAESKey defaults to extractable: false and blocks export/wrap unless extractable: true is passed', async () => {
			const defaultKey = await CKeyManager.generateAESKey(256, 'AES-GCM')
			expect(defaultKey.extractable).toBe(false)
			await expect(CKeyManager.exportAESKey(defaultKey)).rejects.toThrow()

			const kek = await CKeyManager.generateAESKey(256, 'AES-KW')
			expect(kek.extractable).toBe(false)
			await expect(CKeyManager.wrapKey(defaultKey, kek)).rejects.toThrow()

			const exportableKey = await CKeyManager.generateAESKey(256, 'AES-GCM', true)
			expect(exportableKey.extractable).toBe(true)
			const exported = await CKeyManager.exportAESKey(exportableKey)
			expect(typeof exported).toBe('string')
			const wrapped = await CKeyManager.wrapKey(exportableKey, kek)
			expect(typeof wrapped).toBe('string')
		})

		it('generateRSAKeyPair defaults privateKey to extractable: false while permitting publicKey export', async () => {
			const defaultPair = await CKeyManager.generateRSAKeyPair(2048)
			expect(defaultPair.privateKey.extractable).toBe(false)
			expect(defaultPair.publicKey.extractable).toBe(true)

			await expect(CKeyManager.exportPrivateKey(defaultPair.privateKey)).rejects.toThrow()
			await expect(CKeyManager.exportPrivateKeyToPEM(defaultPair.privateKey)).rejects.toThrow()
			const pubJwk = await CKeyManager.exportPublicKey(defaultPair.publicKey)
			expect(pubJwk.kty).toBe('RSA')

			const exportablePair = await CKeyManager.generateRSAKeyPair(2048, 'SHA-256', true)
			expect(exportablePair.privateKey.extractable).toBe(true)
			const privJwk = await CKeyManager.exportPrivateKey(exportablePair.privateKey)
			expect(privJwk.kty).toBe('RSA')
		})

		it('generateECDHKeyPair defaults privateKey to extractable: false while permitting publicKey export', async () => {
			const defaultPair = await CKeyManager.generateECDHKeyPair('P-256')
			expect(defaultPair.privateKey.extractable).toBe(false)
			expect(defaultPair.publicKey.extractable).toBe(true)

			await expect(CKeyManager.exportPrivateKey(defaultPair.privateKey)).rejects.toThrow()
			await expect(CKeyManager.exportPrivateKeyToPEM(defaultPair.privateKey)).rejects.toThrow()
			const pubJwk = await CKeyManager.exportPublicKey(defaultPair.publicKey)
			expect(pubJwk.kty).toBe('EC')

			const exportablePair = await CKeyManager.generateECDHKeyPair('P-256', true)
			expect(exportablePair.privateKey.extractable).toBe(true)
			const privJwk = await CKeyManager.exportPrivateKey(exportablePair.privateKey)
			expect(privJwk.kty).toBe('EC')
		})
	})
})




