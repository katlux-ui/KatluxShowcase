import { describe, it, expect } from 'vitest'
import { AEncryptionProvider } from '#providers/EncryptionProvider/AEncryptionProvider'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CWebCryptoAESCBCProvider } from '#providers/EncryptionProvider/CWebCryptoAESCBCProvider'
import { CNodeCryptoEncryptionProvider } from '#providers/EncryptionProvider/CNodeCryptoEncryptionProvider'
import type { IEncryptedPayload, IEncryptionContext, TCbcKeyProvider, IKeyPair, TRawKey } from '#providers/EncryptionProvider/types'

class CTestEncryptionProvider extends AEncryptionProvider<TRawKey, TRawKey> {
	async callResolveRawKey(keyProvider?: TCbcKeyProvider | IKeyPair): Promise<TRawKey> {
		return this.resolveRawKey(keyProvider)
	}

	callResolveOutboundKeyringOptions(options?: IEncryptionContext): IEncryptionContext {
		return this._resolveOutboundKeyringOptions(options)
	}

	callResolveDecryptionKeyForEnvelope(payload: unknown, options?: IEncryptionContext): TCbcKeyProvider | IKeyPair | undefined {
		return this._resolveDecryptionKeyForEnvelope(payload, options)
	}

	protected override _assertSupportedEnvelopeAlgorithm(): void {}

	protected override async _resolveEncryptKeyMaterial(options?: IEncryptionContext): Promise<TRawKey> {
		return this.resolveRawKey(options?.key)
	}

	protected override async _sealPayload(plaintextBytes: Uint8Array): Promise<IEncryptedPayload> {
		return {
			__encrypted: true,
			ciphertext: Buffer.from(plaintextBytes).toString('base64'),
			iv: 'AAAAAAAAAAAAAAAA',
			alg: 'AES-GCM'
		}
	}

	protected override async _resolveDecryptKeyMaterial(payload: IEncryptedPayload, options?: IEncryptionContext): Promise<TRawKey> {
		const envelopeKey = this._resolveDecryptionKeyForEnvelope(payload, options)
		return this.resolveRawKey(envelopeKey !== undefined ? envelopeKey : options?.key)
	}

	protected override async _unsealPayload(payload: IEncryptedPayload): Promise<Uint8Array> {
		return new Uint8Array(Buffer.from(payload.ciphertext, 'base64'))
	}
}

const FALSY_INVALID_TYPE_KEYS: Array<{ label: string; value: unknown; pattern: RegExp }> = [
	{ label: '0', value: 0, pattern: /ERR_INVALID_KEY_TYPE.*number/ },
	{ label: 'false', value: false, pattern: /ERR_INVALID_KEY_TYPE.*boolean/ },
	{ label: 'NaN', value: Number.NaN, pattern: /ERR_INVALID_KEY_TYPE.*number/ }
]

const EMPTY_STRING_PATTERN = /empty|undefined/i
const FAST_KDF = { kdf: 'pbkdf2' as const, kdfIterations: 1_000 }
const DEFAULT_SECRET = 'default-super-secret-passphrase-value!'
const KEYRING_SECRET = 'keyring-active-secret-passphrase-value!'
const OVERRIDE_SECRET = 'override-per-call-secret-passphrase-value!'

describe('AEncryptionProvider', () => {
	describe('falsy invalid key overrides and keyring entries fail closed', () => {
		it('rejects explicit falsy invalid keyProvider values in resolveRawKey instead of falling back to defaultKey or keyring', async () => {
			const provider = new CTestEncryptionProvider(DEFAULT_SECRET, {
				keys: { v1: KEYRING_SECRET },
				activeKid: 'v1'
			})

			for (const sample of FALSY_INVALID_TYPE_KEYS) {
				await expect(provider.callResolveRawKey(sample.value as any), sample.label).rejects.toThrow(sample.pattern)
			}
			await expect(provider.callResolveRawKey('')).rejects.toThrow(EMPTY_STRING_PATTERN)
		})

		it('rejects falsy invalid active keyring entries eagerly at construction and fails closed on per-call or empty keyring entries', async () => {
			for (const sample of FALSY_INVALID_TYPE_KEYS) {
				expect(() => new CTestEncryptionProvider(DEFAULT_SECRET, {
					keys: { v1: sample.value as any },
					activeKid: 'v1'
				}), `constructor keyring ${sample.label}`).toThrow(sample.pattern)
			}

			const emptyKeyringProvider = new CTestEncryptionProvider(DEFAULT_SECRET, {
				keys: { v1: '' },
				activeKid: 'v1'
			})
			await expect(emptyKeyringProvider.callResolveRawKey()).rejects.toThrow(EMPTY_STRING_PATTERN)
		})

		it('preserves falsy invalid options.key and per-call keyring entries in _resolveOutboundKeyringOptions and _resolveDecryptionKeyForEnvelope', () => {
			const provider = new CTestEncryptionProvider(DEFAULT_SECRET, {
				keys: { v1: KEYRING_SECRET },
				activeKid: 'v1'
			})

			for (const sample of [...FALSY_INVALID_TYPE_KEYS, { label: 'empty string', value: '', pattern: EMPTY_STRING_PATTERN }]) {
				const outbound = provider.callResolveOutboundKeyringOptions({ key: sample.value as any })
				expect(Object.is(outbound.key, sample.value), `outbound ${sample.label}`).toBe(true)
			}

			const defaultOnlyProvider = new CTestEncryptionProvider(DEFAULT_SECRET)
			for (const sample of [...FALSY_INVALID_TYPE_KEYS, { label: 'empty string', value: '', pattern: EMPTY_STRING_PATTERN }]) {
				const decryptKey = defaultOnlyProvider.callResolveDecryptionKeyForEnvelope(
					{ __encrypted: true, ciphertext: 'x', iv: 'y' },
					{ key: sample.value as any }
				)
				expect(Object.is(decryptKey, sample.value), `decrypt ${sample.label}`).toBe(true)
			}

			for (const sample of [...FALSY_INVALID_TYPE_KEYS, { label: 'empty string', value: '', pattern: EMPTY_STRING_PATTERN }]) {
				const outbound = defaultOnlyProvider.callResolveOutboundKeyringOptions({
					keys: { bad: sample.value as any },
					activeKid: 'bad'
				})
				expect(Object.is(outbound.key, sample.value), `bad keyring outbound ${sample.label}`).toBe(true)

				const decryptKey = defaultOnlyProvider.callResolveDecryptionKeyForEnvelope(
					{ __encrypted: true, ciphertext: 'x', iv: 'y', kid: 'bad' },
					{ keys: { bad: sample.value as any } }
				)
				expect(Object.is(decryptKey, sample.value), `bad keyring decrypt ${sample.label}`).toBe(true)
			}
		})

		it('still resolves from active keyring entry or defaultKey when key is omitted, undefined, or null', async () => {
			const defaultOnly = new CTestEncryptionProvider(DEFAULT_SECRET)
			expect(await defaultOnly.callResolveRawKey()).toBe(DEFAULT_SECRET)
			expect(await defaultOnly.callResolveRawKey(undefined)).toBe(DEFAULT_SECRET)
			expect(await defaultOnly.callResolveRawKey(null as any)).toBe(DEFAULT_SECRET)
			expect(defaultOnly.callResolveDecryptionKeyForEnvelope({ __encrypted: true, ciphertext: 'x', iv: 'y' }, { key: undefined })).toBe(DEFAULT_SECRET)
			expect(defaultOnly.callResolveDecryptionKeyForEnvelope({ __encrypted: true, ciphertext: 'x', iv: 'y' }, { key: null as any })).toBe(DEFAULT_SECRET)

			const withKeyring = new CTestEncryptionProvider(DEFAULT_SECRET, {
				keys: { v1: KEYRING_SECRET },
				activeKid: 'v1'
			})
			expect(await withKeyring.callResolveRawKey()).toBe(KEYRING_SECRET)
			expect(await withKeyring.callResolveRawKey(undefined)).toBe(KEYRING_SECRET)
			expect(await withKeyring.callResolveRawKey(null as any)).toBe(KEYRING_SECRET)
			expect(withKeyring.callResolveOutboundKeyringOptions({ key: undefined }).key).toBe(KEYRING_SECRET)
			expect(withKeyring.callResolveOutboundKeyringOptions({ key: null as any }).key).toBe(KEYRING_SECRET)
			expect(await withKeyring.callResolveRawKey(OVERRIDE_SECRET)).toBe(OVERRIDE_SECRET)
		})
	})

	describe('CWebCryptoEncryptionProvider (AES-GCM)', () => {
		it('rejects falsy invalid per-call options.key overrides during encrypt and decrypt instead of falling back to defaultKey', async () => {
			const provider = new CWebCryptoEncryptionProvider(DEFAULT_SECRET, FAST_KDF)
			const encrypted = await provider.encrypt('sensitive-gcm-value')

			for (const sample of FALSY_INVALID_TYPE_KEYS) {
				await expect(provider.encrypt('sensitive-gcm-value', { key: sample.value as any }), `encrypt ${sample.label}`).rejects.toThrow(sample.pattern)
				await expect(provider.decrypt(encrypted, { key: sample.value as any }), `decrypt ${sample.label}`).rejects.toThrow(sample.pattern)
			}
			await expect(provider.encrypt('sensitive-gcm-value', { key: '' })).rejects.toThrow(EMPTY_STRING_PATTERN)
			await expect(provider.decrypt(encrypted, { key: '' })).rejects.toThrow(EMPTY_STRING_PATTERN)
		})

		it('rejects falsy invalid keyring entries eagerly at construction and on per-call overrides instead of falling back to defaultKey', async () => {
			const validProvider = new CWebCryptoEncryptionProvider(DEFAULT_SECRET, {
				...FAST_KDF,
				keys: { v1: KEYRING_SECRET },
				activeKid: 'v1'
			})
			const encrypted = await validProvider.encrypt('keyring-gcm-value')
			const defaultOnlyProvider = new CWebCryptoEncryptionProvider(DEFAULT_SECRET, FAST_KDF)

			for (const sample of FALSY_INVALID_TYPE_KEYS) {
				expect(() => new CWebCryptoEncryptionProvider(DEFAULT_SECRET, {
					...FAST_KDF,
					keys: { v1: sample.value as any },
					activeKid: 'v1'
				}), `constructor keyring ${sample.label}`).toThrow(sample.pattern)
				await expect(defaultOnlyProvider.encrypt('keyring-gcm-value', {
					keys: { v1: sample.value as any },
					activeKid: 'v1'
				}), `encrypt per-call keyring ${sample.label}`).rejects.toThrow(sample.pattern)
				await expect(defaultOnlyProvider.decrypt(encrypted, {
					keys: { v1: sample.value as any }
				}), `decrypt per-call keyring ${sample.label}`).rejects.toThrow(sample.pattern)
			}

			const emptyProvider = new CWebCryptoEncryptionProvider(DEFAULT_SECRET, {
				...FAST_KDF,
				keys: { v1: '' },
				activeKid: 'v1'
			})
			await expect(emptyProvider.encrypt('keyring-gcm-value')).rejects.toThrow(EMPTY_STRING_PATTERN)
			await expect(emptyProvider.decrypt(encrypted)).rejects.toThrow(EMPTY_STRING_PATTERN)
		})

		it('succeeds when options.key is omitted, undefined, null, or a valid override key', async () => {
			const provider = new CWebCryptoEncryptionProvider(DEFAULT_SECRET, FAST_KDF)
			const encDefault = await provider.encrypt('gcm-ok')
			const encUndef = await provider.encrypt('gcm-undef', { key: undefined })
			const encNull = await provider.encrypt('gcm-null', { key: null as any })
			const encOverride = await provider.encrypt('gcm-override', { key: OVERRIDE_SECRET })

			expect(await provider.decrypt(encDefault)).toBe('gcm-ok')
			expect(await provider.decrypt(encUndef, { key: undefined })).toBe('gcm-undef')
			expect(await provider.decrypt(encNull, { key: null as any })).toBe('gcm-null')
			expect(await provider.decrypt(encOverride, { key: OVERRIDE_SECRET })).toBe('gcm-override')
		})
	})

	describe('CWebCryptoAESCBCProvider (AES-CBC)', () => {
		it('rejects falsy invalid per-call options.key overrides during encrypt and decrypt instead of falling back to defaultKey', async () => {
			const provider = new CWebCryptoAESCBCProvider(DEFAULT_SECRET, FAST_KDF)
			const encrypted = await provider.encrypt('sensitive-cbc-value')

			for (const sample of FALSY_INVALID_TYPE_KEYS) {
				await expect(provider.encrypt('sensitive-cbc-value', { key: sample.value as any }), `encrypt ${sample.label}`).rejects.toThrow(sample.pattern)
				await expect(provider.decrypt(encrypted, { key: sample.value as any }), `decrypt ${sample.label}`).rejects.toThrow(sample.pattern)
			}
			await expect(provider.encrypt('sensitive-cbc-value', { key: '' })).rejects.toThrow(EMPTY_STRING_PATTERN)
			await expect(provider.decrypt(encrypted, { key: '' })).rejects.toThrow(EMPTY_STRING_PATTERN)
		})

		it('rejects falsy invalid keyring entries eagerly at construction and on per-call overrides instead of falling back to defaultKey', async () => {
			const validProvider = new CWebCryptoAESCBCProvider(DEFAULT_SECRET, {
				...FAST_KDF,
				keys: { v1: KEYRING_SECRET },
				activeKid: 'v1'
			})
			const encrypted = await validProvider.encrypt('keyring-cbc-value')
			const defaultOnlyProvider = new CWebCryptoAESCBCProvider(DEFAULT_SECRET, FAST_KDF)

			for (const sample of FALSY_INVALID_TYPE_KEYS) {
				expect(() => new CWebCryptoAESCBCProvider(DEFAULT_SECRET, {
					...FAST_KDF,
					keys: { v1: sample.value as any },
					activeKid: 'v1'
				}), `constructor keyring ${sample.label}`).toThrow(sample.pattern)
				await expect(defaultOnlyProvider.encrypt('keyring-cbc-value', {
					keys: { v1: sample.value as any },
					activeKid: 'v1'
				}), `encrypt per-call keyring ${sample.label}`).rejects.toThrow(sample.pattern)
				await expect(defaultOnlyProvider.decrypt(encrypted, {
					keys: { v1: sample.value as any }
				}), `decrypt per-call keyring ${sample.label}`).rejects.toThrow(sample.pattern)
			}

			const emptyProvider = new CWebCryptoAESCBCProvider(DEFAULT_SECRET, {
				...FAST_KDF,
				keys: { v1: '' },
				activeKid: 'v1'
			})
			await expect(emptyProvider.encrypt('keyring-cbc-value')).rejects.toThrow(EMPTY_STRING_PATTERN)
			await expect(emptyProvider.decrypt(encrypted)).rejects.toThrow(EMPTY_STRING_PATTERN)
		})

		it('succeeds when options.key is omitted, undefined, null, or a valid override key', async () => {
			const provider = new CWebCryptoAESCBCProvider(DEFAULT_SECRET, FAST_KDF)
			const encDefault = await provider.encrypt('cbc-ok')
			const encUndef = await provider.encrypt('cbc-undef', { key: undefined })
			const encNull = await provider.encrypt('cbc-null', { key: null as any })
			const encOverride = await provider.encrypt('cbc-override', { key: OVERRIDE_SECRET })

			expect(await provider.decrypt(encDefault)).toBe('cbc-ok')
			expect(await provider.decrypt(encUndef, { key: undefined })).toBe('cbc-undef')
			expect(await provider.decrypt(encNull, { key: null as any })).toBe('cbc-null')
			expect(await provider.decrypt(encOverride, { key: OVERRIDE_SECRET })).toBe('cbc-override')
		})
	})

	describe('CNodeCryptoEncryptionProvider (sync and async)', () => {
		it('rejects falsy invalid per-call options.key overrides in sync and async encrypt/decrypt', async () => {
			const provider = new CNodeCryptoEncryptionProvider(DEFAULT_SECRET, FAST_KDF)
			const encryptedSync = provider.encryptSync('sensitive-node-sync')
			const encryptedAsync = await provider.encrypt('sensitive-node-async')

			for (const sample of FALSY_INVALID_TYPE_KEYS) {
				expect(() => provider.encryptSync('sensitive-node-sync', { key: sample.value as any }), `encryptSync ${sample.label}`).toThrow(sample.pattern)
				expect(() => provider.decryptSync(encryptedSync, { key: sample.value as any }), `decryptSync ${sample.label}`).toThrow(sample.pattern)
				await expect(provider.encrypt('sensitive-node-async', { key: sample.value as any }), `encrypt ${sample.label}`).rejects.toThrow(sample.pattern)
				await expect(provider.decrypt(encryptedAsync, { key: sample.value as any }), `decrypt ${sample.label}`).rejects.toThrow(sample.pattern)
			}

			expect(() => provider.encryptSync('sensitive-node-sync', { key: '' })).toThrow(EMPTY_STRING_PATTERN)
			expect(() => provider.decryptSync(encryptedSync, { key: '' })).toThrow(EMPTY_STRING_PATTERN)
			await expect(provider.encrypt('sensitive-node-async', { key: '' })).rejects.toThrow(EMPTY_STRING_PATTERN)
			await expect(provider.decrypt(encryptedAsync, { key: '' })).rejects.toThrow(EMPTY_STRING_PATTERN)
		})

		it('rejects falsy invalid keyring entries eagerly at construction and on per-call overrides in sync and async encrypt/decrypt', async () => {
			const validProvider = new CNodeCryptoEncryptionProvider(DEFAULT_SECRET, {
				...FAST_KDF,
				keys: { v1: KEYRING_SECRET },
				activeKid: 'v1'
			})
			const encrypted = validProvider.encryptSync('keyring-node-value')
			const defaultOnlyProvider = new CNodeCryptoEncryptionProvider(DEFAULT_SECRET, FAST_KDF)

			for (const sample of FALSY_INVALID_TYPE_KEYS) {
				expect(() => new CNodeCryptoEncryptionProvider(DEFAULT_SECRET, {
					...FAST_KDF,
					keys: { v1: sample.value as any },
					activeKid: 'v1'
				}), `constructor keyring ${sample.label}`).toThrow(sample.pattern)
				expect(() => defaultOnlyProvider.encryptSync('keyring-node-value', {
					keys: { v1: sample.value as any },
					activeKid: 'v1'
				}), `encryptSync per-call keyring ${sample.label}`).toThrow(sample.pattern)
				expect(() => defaultOnlyProvider.decryptSync(encrypted, {
					keys: { v1: sample.value as any }
				}), `decryptSync per-call keyring ${sample.label}`).toThrow(sample.pattern)
				await expect(defaultOnlyProvider.encrypt('keyring-node-value', {
					keys: { v1: sample.value as any },
					activeKid: 'v1'
				}), `encrypt per-call keyring ${sample.label}`).rejects.toThrow(sample.pattern)
				await expect(defaultOnlyProvider.decrypt(encrypted, {
					keys: { v1: sample.value as any }
				}), `decrypt per-call keyring ${sample.label}`).rejects.toThrow(sample.pattern)
			}

			const emptyProvider = new CNodeCryptoEncryptionProvider(DEFAULT_SECRET, {
				...FAST_KDF,
				keys: { v1: '' },
				activeKid: 'v1'
			})
			expect(() => emptyProvider.encryptSync('keyring-node-value')).toThrow(EMPTY_STRING_PATTERN)
			expect(() => emptyProvider.decryptSync(encrypted)).toThrow(EMPTY_STRING_PATTERN)
			await expect(emptyProvider.encrypt('keyring-node-value')).rejects.toThrow(EMPTY_STRING_PATTERN)
			await expect(emptyProvider.decrypt(encrypted)).rejects.toThrow(EMPTY_STRING_PATTERN)
		})

		it('succeeds in sync and async encrypt/decrypt when options.key is omitted, undefined, null, or a valid override key', async () => {
			const provider = new CNodeCryptoEncryptionProvider(DEFAULT_SECRET, FAST_KDF)

			const encSyncDefault = provider.encryptSync('node-sync-ok')
			const encSyncUndef = provider.encryptSync('node-sync-undef', { key: undefined })
			const encSyncNull = provider.encryptSync('node-sync-null', { key: null as any })
			const encSyncOverride = provider.encryptSync('node-sync-override', { key: OVERRIDE_SECRET })

			expect(provider.decryptSync(encSyncDefault)).toBe('node-sync-ok')
			expect(provider.decryptSync(encSyncUndef, { key: undefined })).toBe('node-sync-undef')
			expect(provider.decryptSync(encSyncNull, { key: null as any })).toBe('node-sync-null')
			expect(provider.decryptSync(encSyncOverride, { key: OVERRIDE_SECRET })).toBe('node-sync-override')

			const encAsyncDefault = await provider.encrypt('node-async-ok')
			const encAsyncUndef = await provider.encrypt('node-async-undef', { key: undefined })
			const encAsyncNull = await provider.encrypt('node-async-null', { key: null as any })
			const encAsyncOverride = await provider.encrypt('node-async-override', { key: OVERRIDE_SECRET })

			expect(await provider.decrypt(encAsyncDefault)).toBe('node-async-ok')
			expect(await provider.decrypt(encAsyncUndef, { key: undefined })).toBe('node-async-undef')
			expect(await provider.decrypt(encAsyncNull, { key: null as any })).toBe('node-async-null')
			expect(await provider.decrypt(encAsyncOverride, { key: OVERRIDE_SECRET })).toBe('node-async-override')
		})
	})
})
