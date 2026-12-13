import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import {
	createEncryptionProvider,
	CWebCryptoEncryptionProvider,
	CWebCryptoAESCBCProvider,
	CNodeCryptoEncryptionProvider,
	CRSAEncryptionProvider,
	CKeyManager,
	createEncryptionStream
} from '#providers/EncryptionProvider/index'

describe('TASK-134: Encryption key type whitelisting, options-object guard, and hybrid routing', () => {
	const realPassword = 'correct-horse-battery-staple-super-secret-password!'
	const valid32ByteKey = new Uint8Array(32).fill(0xab)

	describe('Options object passed as key parameter throws actionable error', () => {
		it('rejects { key, kid, kdf, kdfIterations } in CWebCryptoEncryptionProvider constructor', () => {
			const badOptions = {
				key: realPassword,
				kid: 'tenant-v1',
				kdf: 'pbkdf2',
				kdfIterations: 10_000
			}
			expect(() => {
				// @ts-expect-error options object must fail compile-time check as key param
				return new CWebCryptoEncryptionProvider(badOptions)
			}).toThrow(/ERR_INVALID_KEY_TYPE[\s\S]*options object[\s\S]*createEncryptionProvider/)
		})

		it('rejects { key, kid, kdf } in CWebCryptoAESCBCProvider constructor (never coerces to "[object Object]")', () => {
			const badCbcOptions = {
				key: realPassword,
				kid: 'legacy-v1',
				kdf: 'pbkdf2'
			}
			expect(() => {
				// @ts-expect-error options object must fail compile-time check as key param
				return new CWebCryptoAESCBCProvider(badCbcOptions)
			}).toThrow(/ERR_INVALID_KEY_TYPE[\s\S]*options object[\s\S]*createEncryptionProvider/)

			const badKeyOnlyOptions = { key: realPassword }
			expect(() => {
				// @ts-expect-error options object without kdf must also fail
				return new CWebCryptoAESCBCProvider(badKeyOnlyOptions)
			}).toThrow(/ERR_INVALID_KEY_TYPE[\s\S]*options object/)
		})

		it('rejects { key, kid } in CNodeCryptoEncryptionProvider constructor', () => {
			const badNodeOptions = {
				key: realPassword,
				kid: 'server-v1'
			}
			expect(() => {
				// @ts-expect-error options object must fail compile-time check as key param
				return new CNodeCryptoEncryptionProvider(badNodeOptions)
			}).toThrow(/ERR_INVALID_KEY_TYPE[\s\S]*options object[\s\S]*createEncryptionProvider/)
		})

		it('rejects { keys, activeKid } and { algorithm, key } passed as first argument', () => {
			const badKeyringOptions = {
				keys: { k1: realPassword },
				activeKid: 'k1'
			}
			expect(() => {
				// @ts-expect-error keyring options object must be passed as 2nd arg or via createEncryptionProvider
				return new CWebCryptoEncryptionProvider(badKeyringOptions)
			}).toThrow(/ERR_INVALID_KEY_TYPE[\s\S]*options object/)

			const badAlgOptions = {
				algorithm: 'AES-GCM',
				key: realPassword
			}
			expect(() => {
				// @ts-expect-error options object with string algorithm must not be mistaken for CryptoKey
				return new CWebCryptoEncryptionProvider(badAlgOptions)
			}).toThrow(/ERR_INVALID_KEY_TYPE[\s\S]*options object/)
		})
	})

	describe('Unsupported key types are rejected across constructors, callbacks, setDefaultKey, and CKeyManager', () => {
		const jwkKey = { kty: 'oct', k: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', alg: 'A256GCM' }
		const invalidSamples: Array<{ label: string; value: unknown; pattern: RegExp }> = [
			{ label: 'JWK object', value: jwkKey, pattern: /ERR_INVALID_KEY_TYPE.*JWK object/ },
			{ label: 'plain object', value: { secret: realPassword }, pattern: /ERR_INVALID_KEY_TYPE.*plain object/ },
			{ label: 'Date instance', value: new Date(), pattern: /ERR_INVALID_KEY_TYPE.*Date/ },
			{ label: 'number', value: 123456, pattern: /ERR_INVALID_KEY_TYPE.*number/ },
			{ label: 'boolean', value: true, pattern: /ERR_INVALID_KEY_TYPE.*boolean/ },
			{ label: 'Array', value: [1, 2, 3, 4], pattern: /ERR_INVALID_KEY_TYPE.*Array/ }
		]

		it('rejects unsupported types directly in symmetric provider constructors', () => {
			for (const sample of invalidSamples) {
				expect(() => new CWebCryptoEncryptionProvider(sample.value as any), `GCM: ${sample.label}`).toThrow(sample.pattern)
				expect(() => new CWebCryptoAESCBCProvider(sample.value as any), `CBC: ${sample.label}`).toThrow(sample.pattern)
				expect(() => new CNodeCryptoEncryptionProvider(sample.value as any), `Node: ${sample.label}`).toThrow(sample.pattern)
			}
		})

		it('rejects invalid compile-time types on constructors', () => {
			expect(() => {
				// @ts-expect-error Date is not a valid key type
				return new CWebCryptoEncryptionProvider(new Date())
			}).toThrow(/ERR_INVALID_KEY_TYPE/)

			expect(() => {
				// @ts-expect-error number is not a valid key type
				return new CWebCryptoAESCBCProvider(42)
			}).toThrow(/ERR_INVALID_KEY_TYPE/)

			expect(() => {
				// @ts-expect-error JWK object is not a valid key type
				return new CNodeCryptoEncryptionProvider({ kty: 'oct', k: 'abc' })
			}).toThrow(/ERR_INVALID_KEY_TYPE/)
		})

		it('rejects asymmetric IKeyPair passed directly to symmetric providers', async () => {
			const rsaPair = await CRSAEncryptionProvider.generateKeyPair(2048)
			expect(() => {
				// @ts-expect-error asymmetric IKeyPair must not be accepted by symmetric AES-GCM provider
				return new CWebCryptoEncryptionProvider(rsaPair)
			}).toThrow(/ERR_INVALID_KEY_TYPE/)

			expect(() => {
				// @ts-expect-error asymmetric IKeyPair must not be accepted by symmetric AES-CBC provider
				return new CWebCryptoAESCBCProvider(rsaPair)
			}).toThrow(/ERR_INVALID_KEY_TYPE/)

			expect(() => {
				// @ts-expect-error asymmetric IKeyPair must not be accepted by Node symmetric provider
				return new CNodeCryptoEncryptionProvider(rsaPair)
			}).toThrow(/ERR_INVALID_KEY_TYPE/)
		})

		it('rejects functions returning unsupported key types on encrypt/decrypt/encryptSync', async () => {
			const badCallbacks: Array<{ label: string; fn: () => any; pattern: RegExp }> = [
				{ label: 'sync options object', fn: () => ({ key: realPassword }), pattern: /ERR_INVALID_KEY_TYPE.*options object/ },
				{ label: 'async options object', fn: async () => ({ key: realPassword, kid: 'v1' }), pattern: /ERR_INVALID_KEY_TYPE.*options object/ },
				{ label: 'JWK object', fn: () => jwkKey, pattern: /ERR_INVALID_KEY_TYPE.*JWK object/ },
				{ label: 'Date', fn: () => new Date(), pattern: /ERR_INVALID_KEY_TYPE.*Date/ },
				{ label: 'number', fn: () => 99999, pattern: /ERR_INVALID_KEY_TYPE.*number/ },
				{ label: 'nested function', fn: () => () => realPassword, pattern: /ERR_INVALID_KEY_TYPE.*function/ }
			]

			for (const cb of badCallbacks) {
				const gcm = new CWebCryptoEncryptionProvider(cb.fn)
				await expect(gcm.encrypt({ hello: 'world' }), `GCM ${cb.label}`).rejects.toThrow(cb.pattern)

				const cbc = new CWebCryptoAESCBCProvider(cb.fn)
				await expect(cbc.encrypt({ hello: 'world' }), `CBC ${cb.label}`).rejects.toThrow(cb.pattern)

				const node = new CNodeCryptoEncryptionProvider(cb.fn)
				await expect(node.encrypt({ hello: 'world' }), `Node async ${cb.label}`).rejects.toThrow(cb.pattern)
				if (!cb.label.startsWith('async')) {
					expect(() => node.encryptSync({ hello: 'world' }), `Node sync ${cb.label}`).toThrow(cb.pattern)
				}
			}
		})

		it('rejects unsupported types passed via setDefaultKey() and per-call options.key', async () => {
			const gcm = new CWebCryptoEncryptionProvider(realPassword, { kdfIterations: 1_000 })
			expect(() => gcm.setDefaultKey({ key: realPassword } as any)).toThrow(/ERR_INVALID_KEY_TYPE/)
			expect(() => gcm.setDefaultKey(12345 as any)).toThrow(/ERR_INVALID_KEY_TYPE/)
			await expect(gcm.encrypt('secret', { key: { key: realPassword } as any })).rejects.toThrow(/ERR_INVALID_KEY_TYPE/)
			await expect(gcm.encrypt('secret', { key: new Date() as any })).rejects.toThrow(/ERR_INVALID_KEY_TYPE/)
		})

		it('rejects unsupported types in CKeyManager.deriveKey, deriveAuthAndEncryptionKeys, and deriveBlindIndexHmacKey', async () => {
			for (const sample of invalidSamples) {
				await expect(
					CKeyManager.deriveKey(sample.value as any, { kdf: 'pbkdf2', iterations: 1_000 }),
					`deriveKey: ${sample.label}`
				).rejects.toThrow(sample.pattern)

				await expect(
					CKeyManager.deriveAuthAndEncryptionKeys(sample.value as any, undefined, { iterations: 1_000 }),
					`deriveAuthAndEncryptionKeys: ${sample.label}`
				).rejects.toThrow(sample.pattern)

				await expect(
					CKeyManager.deriveBlindIndexHmacKey(sample.value as any, { kdfIterations: 1_000 }),
					`deriveBlindIndexHmacKey: ${sample.label}`
				).rejects.toThrow(sample.pattern)
			}

			// Options object passed to deriveKey must also throw actionable error (never produce empty-password key!)
			await expect(
				CKeyManager.deriveKey({ key: realPassword, kid: 'v1' } as any, { kdf: 'pbkdf2', iterations: 1_000 })
			).rejects.toThrow(/ERR_INVALID_KEY_TYPE.*options object/)
		})

		it('rejects unsupported key types in createEncryptionStream', async () => {
			const stream = createEncryptionStream({ key: { key: realPassword } as any, kdfIterations: 1_000 })
			const writer = stream.writable.getWriter()
			await expect(writer.write(new Uint8Array([1, 2, 3]))).rejects.toThrow(/ERR_INVALID_KEY_TYPE/)
		})
	})

	describe('Positive pairs: whitelisted key types and canonical createEncryptionProvider work securely', () => {
		it('createEncryptionProvider derives from the real password and cannot be decrypted with an empty password', async () => {
			const cipher = createEncryptionProvider({
				algorithm: 'AES-GCM',
				key: realPassword,
				kid: 'tenant-v1',
				kdf: 'pbkdf2',
				kdfIterations: 10_000
			})

			const envelope = await cipher.encrypt({ ssn: '123-45-6789' })
			expect(envelope.kdf).toBe('PBKDF2')
			expect(envelope.kid).toBe('tenant-v1')
			expect(await cipher.decrypt(envelope)).toEqual({ ssn: '123-45-6789' })

			// Raw WebCrypto attempt with empty password must fail authentication
			const saltBytes = CKeyManager.fromBase64(envelope.salt!)
			const ivBytes = CKeyManager.fromBase64(envelope.iv!)
			const ctBytes = CKeyManager.fromBase64(envelope.ciphertext)
			const emptyBaseKey = await crypto.subtle.importKey('raw', new Uint8Array(0), 'PBKDF2', false, ['deriveKey'])
			const emptyDerived = await crypto.subtle.deriveKey(
				{ name: 'PBKDF2', salt: saltBytes as BufferSource, iterations: envelope.iter!, hash: 'SHA-256' },
				emptyBaseKey,
				{ name: 'AES-GCM', length: 256 },
				false,
				['decrypt']
			)
			await expect(
				crypto.subtle.decrypt({ name: 'AES-GCM', iv: ivBytes as BufferSource }, emptyDerived, ctBytes as BufferSource)
			).rejects.toThrow()
		})

		it('accepts string, Uint8Array, ArrayBuffer, Buffer, CryptoKey, and callback functions across providers', async () => {
			const cryptoKey = await CKeyManager.generateAESKey(256, 'AES-GCM', true)
			const arrayBuf = valid32ByteKey.buffer.slice(0)
			const nodeBuf = Buffer.from(valid32ByteKey)

			for (const key of [realPassword, valid32ByteKey, arrayBuf, nodeBuf, cryptoKey, () => realPassword, async () => valid32ByteKey]) {
				const gcm = new CWebCryptoEncryptionProvider(key, { kdfIterations: 1_000 })
				const enc = await gcm.encrypt({ ok: true })
				expect(await gcm.decrypt(enc)).toEqual({ ok: true })
			}

			// CBC supports pre-derived { encKey, macKey } CryptoKey pair in addition to string/bytes/CryptoKey/fn
			const encKey = await crypto.subtle.generateKey({ name: 'AES-CBC', length: 256 }, false, ['encrypt', 'decrypt'])
			const macKey = await crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign', 'verify'])
			const cbc = new CWebCryptoAESCBCProvider({ encKey, macKey })
			const cbcEnv = await cbc.encrypt({ mode: 'cbc-pair' })
			expect(await cbc.decrypt(cbcEnv)).toEqual({ mode: 'cbc-pair' })

			// Node provider accepts string, Uint8Array, ArrayBuffer, Buffer, sync fn
			for (const key of [realPassword, valid32ByteKey, arrayBuf, nodeBuf, () => valid32ByteKey]) {
				const node = new CNodeCryptoEncryptionProvider(key, { kdfIterations: 1_000 })
				const enc = node.encryptSync({ node: true })
				expect(node.decryptSync(enc)).toEqual({ node: true })
			}

			// CKeyManager.deriveKey accepts string, Uint8Array, ArrayBuffer
			const d1 = await CKeyManager.deriveKey(realPassword, { kdf: 'pbkdf2', iterations: 1_000 })
			const d2 = await CKeyManager.deriveKey(valid32ByteKey, { kdf: 'hkdf' })
			const d3 = await CKeyManager.deriveKey(arrayBuf, { kdf: 'hkdf' })
			expect(d1.key.algorithm.name).toBe('AES-GCM')
			expect(d2.key.algorithm.name).toBe('AES-GCM')
			expect(d3.key.algorithm.name).toBe('AES-GCM')
		})
	})

	describe('MCP manifest recipes use canonical createEncryptionProvider(options) entry point', () => {
		const manifestDataDir = resolve(process.cwd(), 'packages/katlux-mcp-helper/src/data')
		const symmetricProviders = [
			'CWebCryptoEncryptionProvider',
			'CWebCryptoAESCBCProvider',
			'CNodeCryptoEncryptionProvider'
		] as const
		const symmetricOptionsCtorRe = new RegExp(
			`\\bnew\\s+(?:${symmetricProviders.join('|')})\\s*\\(\\s*\\{`
		)
		const symmetricLiteralKeyCtorRe = new RegExp(
			`\\bnew\\s+(?:${symmetricProviders.join('|')})\\s*\\(\\s*['"\`]`
		)
		const hardCodedKeyPropRe = /\b(?:key|hmacKey)\s*:\s*['"`][^'"`]+['"`]/

		function collectStringFields(node: unknown, path = '$'): Array<{ path: string; value: string }> {
			if (typeof node === 'string') {
				return [{ path, value: node }]
			}
			if (Array.isArray(node)) {
				return node.flatMap((item, idx) => collectStringFields(item, `${path}[${idx}]`))
			}
			if (node && typeof node === 'object') {
				return Object.entries(node).flatMap(([k, v]) => collectStringFields(v, `${path}.${k}`))
			}
			return []
		}

		it('providers.manifest.json does not pass options objects or literal keys to symmetric provider constructors', () => {
			const manifestPath = join(manifestDataDir, 'providers.manifest.json')
			const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8'))

			for (const name of ['EncryptionProvider', 'CWebCryptoEncryptionProvider', 'CECDHEncryptionProvider', 'CNodeCryptoEncryptionProvider']) {
				const recipe: string = manifest[name]?.recipe || ''
				expect(recipe, `${name} recipe should use EncryptionProviderFactory.create`).toContain('EncryptionProviderFactory.create(')
				expect(recipe, `${name} recipe should use EEncryptionAlgorithm`).toContain('EEncryptionAlgorithm.')
				expect(recipe, `${name} recipe must not pass options object to symmetric constructors`).not.toMatch(symmetricOptionsCtorRe)
				expect(recipe, `${name} recipe must not pass hard-coded literal keys`).not.toMatch(symmetricLiteralKeyCtorRe)
				expect(recipe, `${name} recipe must not contain hard-coded key/hmacKey properties`).not.toMatch(hardCodedKeyPropRe)
			}
		})

		it('encryption.manifest.json uses canonical factory or 2-arg constructors without hard-coded literal keys', () => {
			const manifestPath = join(manifestDataDir, 'encryption.manifest.json')
			const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8'))

			for (const name of symmetricProviders) {
				const recipe: string = manifest.providers?.[name]?.recipe || ''
				expect(recipe, `${name} recipe should exist`).toBeTruthy()
				expect(recipe, `${name} recipe should use EncryptionProviderFactory.create`).toContain('EncryptionProviderFactory.create(')
				expect(recipe, `${name} recipe should use EEncryptionAlgorithm`).toContain('EEncryptionAlgorithm.')
				expect(recipe, `${name} recipe must not pass options object to symmetric constructors`).not.toMatch(symmetricOptionsCtorRe)
				expect(recipe, `${name} recipe must not pass hard-coded literal keys`).not.toMatch(symmetricLiteralKeyCtorRe)
				expect(recipe, `${name} recipe must not contain hard-coded key/hmacKey properties`).not.toMatch(hardCodedKeyPropRe)
			}

			for (const [key, integration] of Object.entries<any>(manifest.integrations || {})) {
				const example: string = integration?.example || ''
				expect(example, `integration ${key} must not pass options object to symmetric constructors`).not.toMatch(symmetricOptionsCtorRe)
				expect(example, `integration ${key} must not pass hard-coded literal keys`).not.toMatch(symmetricLiteralKeyCtorRe)
				expect(example, `integration ${key} must not contain hard-coded key/hmacKey properties`).not.toMatch(hardCodedKeyPropRe)
			}
		})

		it('all *.manifest.json files in mcp-helper data never pass options objects or literal keys to symmetric constructors', () => {
			const manifestFiles = readdirSync(manifestDataDir).filter(f => f.endsWith('.manifest.json')).sort()
			expect(manifestFiles).toContain('encryption.manifest.json')
			expect(manifestFiles).toContain('providers.manifest.json')

			for (const file of manifestFiles) {
				const parsed = JSON.parse(readFileSync(join(manifestDataDir, file), 'utf-8'))
				const stringFields = collectStringFields(parsed)
				for (const { path, value } of stringFields) {
					expect(
						value,
						`${file} (${path}) must not pass an options object as 1st arg to a symmetric provider constructor`
					).not.toMatch(symmetricOptionsCtorRe)
					expect(
						value,
						`${file} (${path}) must not pass a hard-coded string literal key to a symmetric provider constructor`
					).not.toMatch(symmetricLiteralKeyCtorRe)
				}
			}
		})
	})
})

