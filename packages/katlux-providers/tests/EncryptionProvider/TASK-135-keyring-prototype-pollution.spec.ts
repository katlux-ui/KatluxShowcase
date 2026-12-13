import { describe, it, expect, afterEach } from 'vitest'
import {
	lookupKeyringEntry,
	hasKeyringEntry,
	getKeyringKids,
	isForbiddenKeyringKid
} from '#providers/EncryptionProvider/cryptoUtils'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CWebCryptoAESCBCProvider } from '#providers/EncryptionProvider/CWebCryptoAESCBCProvider'
import { CNodeCryptoEncryptionProvider } from '#providers/EncryptionProvider/CNodeCryptoEncryptionProvider'
import { CRSAEncryptionProvider } from '#providers/EncryptionProvider/CRSAEncryptionProvider'
import { CECDHEncryptionProvider } from '#providers/EncryptionProvider/CECDHEncryptionProvider'
import {
	createEncryptionStream,
	createDecryptionStream
} from '#providers/EncryptionProvider/CWebCryptoStreamCipher'
import { reencryptBatch } from '#providers/EncryptionProvider/reencrypt/reencryptBatch'
import { reencryptDataset } from '#providers/EncryptionProvider/reencryptDataset'
import {
	resolveAsymmetricPublicKeyAndKid,
	resolveAsymmetricPrivateKeyForDecrypt
} from '#providers/EncryptionProvider/encryptionHelpers'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import { RequestProvider } from '#providers/RequestProvider/RequestProvider'
import type { IEncryptedPayload } from '#providers/EncryptionProvider/types'

async function runStream(
	chunks: Uint8Array[],
	transform: TransformStream<Uint8Array, Uint8Array>
): Promise<Uint8Array> {
	const readable = new ReadableStream<Uint8Array>({
		start(controller) {
			for (const chunk of chunks) {
				controller.enqueue(chunk)
			}
			controller.close()
		}
	})
	const reader = readable.pipeThrough(transform).getReader()
	const output: Uint8Array[] = []
	let totalLen = 0
	while (true) {
		const { done, value } = await reader.read()
		if (done) break
		output.push(value)
		totalLen += value.length
	}
	const result = new Uint8Array(totalLen)
	let offset = 0
	for (const chunk of output) {
		result.set(chunk, offset)
		offset += chunk.length
	}
	return result
}

const PROTOTYPE_KIDS = ['toString', 'constructor', '__proto__', 'prototype', 'valueOf', 'hasOwnProperty'] as const
const OBJECT_PROTOTYPE_TOSTRING_RESULT = Object.prototype.toString.call(undefined) // "[object Undefined]"

describe('TASK-135: Keyring Prototype-Pollution & Object.prototype kid Lookup Prevention', () => {
	afterEach(() => {
		RequestProvider.resetEphemeralKeyDiscriminators()
	})

	describe('lookupKeyringEntry / hasKeyringEntry / getKeyringKids / isForbiddenKeyringKid', () => {
		it('resolves own safe keys from plain Record, null-prototype objects, and Map', () => {
			const record = { v1: 'secret-v1', v2: 'secret-v2' }
			expect(lookupKeyringEntry(record, 'v1')).toBe('secret-v1')
			expect(lookupKeyringEntry(record, 'v2')).toBe('secret-v2')
			expect(lookupKeyringEntry(record, 'missing')).toBeUndefined()
			expect(hasKeyringEntry(record, 'v1')).toBe(true)
			expect(hasKeyringEntry(record, 'missing')).toBe(false)
			expect(getKeyringKids(record)).toEqual(['v1', 'v2'])

			const nullProto: Record<string, string> = Object.create(null)
			nullProto.k1 = 'secret-null-proto'
			expect(lookupKeyringEntry(nullProto, 'k1')).toBe('secret-null-proto')
			expect(hasKeyringEntry(nullProto, 'k1')).toBe(true)

			const mapKeyring = new Map<string, string>([['m1', 'secret-map-1']])
			expect(lookupKeyringEntry(mapKeyring, 'm1')).toBe('secret-map-1')
			expect(hasKeyringEntry(mapKeyring, 'm1')).toBe(true)
			expect(getKeyringKids(mapKeyring)).toEqual(['m1'])
		})

		it('rejects Object.prototype and prototype-pollution keys across plain objects, Maps, and inherited prototypes', () => {
			const record = { v1: 'real-secret' }
			const inherited = Object.assign(Object.create({ inheritedKid: 'attacker-key' }), { v1: 'real-secret' })
			const ownForbidden: Record<string, string> = { v1: 'real-secret' }
			for (const badKid of PROTOTYPE_KIDS) {
				Object.defineProperty(ownForbidden, badKid, {
					value: 'defined-bad',
					enumerable: true,
					configurable: true
				})
			}
			const mapWithForbidden = new Map<string, string>([
				['v1', 'real-secret'],
				['toString', 'bad'],
				['__proto__', 'bad'],
				['constructor', 'bad'],
				['prototype', 'bad']
			])

			for (const badKid of PROTOTYPE_KIDS) {
				expect(isForbiddenKeyringKid(badKid)).toBe(true)
				expect(lookupKeyringEntry(record, badKid)).toBeUndefined()
				expect(hasKeyringEntry(record, badKid)).toBe(false)
				expect(lookupKeyringEntry(ownForbidden, badKid)).toBeUndefined()
				expect(hasKeyringEntry(ownForbidden, badKid)).toBe(false)
				expect(lookupKeyringEntry(mapWithForbidden, badKid)).toBeUndefined()
				expect(hasKeyringEntry(mapWithForbidden, badKid)).toBe(false)
			}

			// Inherited property via prototype chain must be ignored by Object.hasOwn
			expect(lookupKeyringEntry(inherited, 'inheritedKid')).toBeUndefined()
			expect(hasKeyringEntry(inherited, 'inheritedKid')).toBe(false)
			expect(lookupKeyringEntry(inherited, 'v1')).toBe('real-secret')

			// getKeyringKids excludes forbidden keys and inherited keys
			expect(getKeyringKids(ownForbidden)).toEqual(['v1'])
			expect(getKeyringKids(mapWithForbidden)).toEqual(['v1'])
			expect(getKeyringKids(inherited)).toEqual(['v1'])

			// Edge inputs
			expect(lookupKeyringEntry(null, 'v1')).toBeUndefined()
			expect(lookupKeyringEntry(undefined, 'v1')).toBeUndefined()
			expect(lookupKeyringEntry(record, '')).toBeUndefined()
			expect(lookupKeyringEntry(record, undefined)).toBeUndefined()
			expect(isForbiddenKeyringKid('')).toBe(true)
			expect(isForbiddenKeyringKid(null)).toBe(true)
			expect(isForbiddenKeyringKid(123)).toBe(true)
			expect(isForbiddenKeyringKid('v1')).toBe(false)
		})
	})

	describe('CWebCryptoStreamCipher prototype kid injection prevention', () => {
		it('rejects a forged stream with kid: "toString" encrypted using Object.prototype.toString() output', async () => {
			const victimKey = await CKeyManager.generateAESKey(256, 'AES-KW', true)
			const forgedPlaintext = new TextEncoder().encode('FORGED STREAM PAYLOAD')

			// Attacker encrypts using "[object Undefined]" (what Object.prototype.toString() returns)
			const forgedStream = await runStream(
				[forgedPlaintext],
				createEncryptionStream({
					key: OBJECT_PROTOTYPE_TOSTRING_RESULT,
					kid: 'toString',
					kdfIterations: 1000
				})
			)

			// Victim with a single real key in keyring MUST reject
			await expect(
				runStream(
					[forgedStream],
					createDecryptionStream({
						keyring: { v1: victimKey },
						kdfIterations: 1000
					})
				)
			).rejects.toThrow('ERR_STREAM_UNSUPPORTED')

			// Victim with `keys` alias and fallback `key` MUST also reject
			await expect(
				runStream(
					[forgedStream],
					createDecryptionStream({
						keys: { v1: victimKey },
						key: victimKey,
						kdfIterations: 1000
					})
				)
			).rejects.toThrow('ERR_STREAM_UNSUPPORTED')

			// Victim with empty keyring + fallback key MUST also reject
			await expect(
				runStream(
					[forgedStream],
					createDecryptionStream({
						keyring: {},
						key: OBJECT_PROTOTYPE_TOSTRING_RESULT,
						kdfIterations: 1000
					})
				)
			).rejects.toThrow('ERR_STREAM_UNSUPPORTED')
		})

		it('rejects streams with __proto__, constructor, prototype, or unknown non-own kids and accepts valid own kids', async () => {
			const victimKey = await CKeyManager.generateAESKey(256, 'AES-KW', true)
			const payload = new TextEncoder().encode('Authentic stream payload')

			for (const badKid of ['__proto__', 'constructor', 'prototype']) {
				const forged = await runStream(
					[payload],
					createEncryptionStream({ key: victimKey, kid: badKid })
				)
				await expect(
					runStream([forged], createDecryptionStream({ keyring: { v1: victimKey }, key: victimKey }))
				).rejects.toThrow('ERR_STREAM_UNSUPPORTED')
			}

			// Inherited prototype property on keyring must not be used
			const inheritedKeyring = Object.assign(Object.create({ leaked: victimKey }), { v1: victimKey })
			const inheritedKidStream = await runStream(
				[payload],
				createEncryptionStream({ key: victimKey, kid: 'leaked' })
			)
			await expect(
				runStream([inheritedKidStream], createDecryptionStream({ keyring: inheritedKeyring }))
			).rejects.toThrow('ERR_STREAM_UNSUPPORTED')

			// Positive case: own kid in keyring decrypts cleanly
			const validStream = await runStream(
				[payload],
				createEncryptionStream({ key: victimKey, kid: 'v1' })
			)
			const decrypted = await runStream(
				[validStream],
				createDecryptionStream({ keyring: { v1: victimKey } })
			)
			expect(new TextDecoder().decode(decrypted)).toBe('Authentic stream payload')
		})
	})

	describe('reencryptKeyring / reencryptBatch / reencryptDataset prototype kid injection prevention', () => {
		it('refuses to decrypt and re-encrypt forged envelopes with kid: "toString" (strict and non-strict)', async () => {
			const v1Key = await CKeyManager.generateAESKey(256, 'AES-GCM', true)
			const v2Key = await CKeyManager.generateAESKey(256, 'AES-GCM', true)

			// Attacker creates forged row envelope encrypted with "[object Undefined]" and kid: "toString"
			// with valid canonical field AAD so that without the fix reencryptBatch would decrypt & migrate it
			const attackerCipher = new CWebCryptoEncryptionProvider(OBJECT_PROTOTYPE_TOSTRING_RESULT, {
				kdf: 'pbkdf2',
				kdfIterations: 1000,
				kid: 'toString'
			})
			const row = await attackerCipher.encrypt(
				{ id: 'row-1', updatedAt: '2026-01-01T00:00:00Z', secret: 'FORGED-DATA' },
				{ fields: ['secret'], kid: 'toString' }
			)

			// Strict mode with abortOnError: must throw ERR_REKEY_KEY_MISSING
			await expect(
				reencryptBatch([row], {
					keyring: { v1: v1Key, v2: v2Key },
					targetKid: 'v2',
					encryptedFields: ['secret'],
					strict: true,
					abortOnError: true,
					versionField: 'updatedAt'
				})
			).rejects.toThrow(/ERR_REKEY_KEY_MISSING/)

			// Non-strict mode with record error handling: must record failure and NOT migrate
			await (globalThis as any).allowExpectedWarnings(async () => {
				const batchRes = await reencryptBatch([row], {
					keyring: { v1: v1Key, v2: v2Key },
					targetKid: 'v2',
					encryptedFields: ['secret'],
					strict: false,
					onRowError: 'record',
					versionField: 'updatedAt'
				})
				expect(batchRes.migratedCount).toBe(0)
				expect(batchRes.failedRows.length).toBe(1)
				expect(String(batchRes.failedRows[0].error)).toMatch(/ERR_REKEY_KEY_MISSING/)
				expect(batchRes.rows[0].needsUpdate).toBe(false)

				// Target kid set to prototype property must also fail fast
				await expect(
					reencryptBatch([row], {
						keyring: { v1: v1Key },
						targetKid: 'toString',
						encryptedFields: ['secret']
					})
				).rejects.toThrow(/ERR_REKEY_KEY_MISSING/)

				// reencryptDataset must also refuse to migrate forged kid: "toString" rows
				let updateCalled = false
				const datasetRes = await reencryptDataset({
					keyring: { v1: v1Key, v2: v2Key },
					targetKid: 'v2',
					encryptedFields: ['secret'],
					strict: true,
					versionField: 'updatedAt',
					fetchBatch: async (cursor) => cursor ? { rows: [] } : { rows: [row] },
					updateRow: async () => {
						updateCalled = true
						return true
					}
				})
				expect(updateCalled).toBe(false)
				expect(datasetRes.migratedRows).toBe(0)
				expect(datasetRes.failedRows?.length).toBe(1)
			})
		})

		it('rejects inherited prototype keyring entries and migrates valid own-kid rows cleanly', async () => {
			const v1Key = await CKeyManager.generateAESKey(256, 'AES-GCM', true)
			const v2Key = await CKeyManager.generateAESKey(256, 'AES-GCM', true)
			const attackerKey = await CKeyManager.generateAESKey(256, 'AES-GCM', true)

			const attackerCipher = new CWebCryptoEncryptionProvider(attackerKey, { kid: 'inherited' })
			const forgedRow = await attackerCipher.encrypt(
				{ id: 'bad', updatedAt: 1, secret: 'forged' },
				{ fields: ['secret'], kid: 'inherited' }
			)

			const legitCipher = new CWebCryptoEncryptionProvider(v1Key, { kid: 'v1' })
			const legitRow = await legitCipher.encrypt(
				{ id: 'good', updatedAt: 1, secret: 'authentic-secret' },
				{ fields: ['secret'], kid: 'v1' }
			)

			const pollutedKeyring = Object.assign(
				Object.create({ inherited: attackerKey }),
				{ v1: v1Key, v2: v2Key }
			)

			// Negative: inherited keyring key must be rejected
			await expect(
				reencryptBatch([forgedRow], {
					keyring: pollutedKeyring,
					targetKid: 'v2',
					encryptedFields: ['secret'],
					abortOnError: true,
					versionField: 'updatedAt'
				})
			).rejects.toThrow(/ERR_REKEY_KEY_MISSING/)

			// Positive: own key 'v1' migrates cleanly to 'v2'
			const okRes = await reencryptBatch([legitRow], {
				keyring: pollutedKeyring,
				targetKid: 'v2',
				encryptedFields: ['secret'],
				abortOnError: true,
				versionField: 'updatedAt'
			})
			expect(okRes.migratedCount).toBe(1)
			expect(okRes.rows[0].needsUpdate).toBe(true)
			expect(okRes.rows[0].patch.secret?.kid).toBe('v2')

			const verifyCipher = new CWebCryptoEncryptionProvider(undefined, { keys: { v2: v2Key }, activeKid: 'v2' })
			const decryptedRow = await verifyCipher.decrypt(okRes.rows[0].row, { fields: ['secret'] })
			expect(decryptedRow.secret).toBe('authentic-secret')
		})
	})

	describe('AES providers (WebCrypto GCM, WebCrypto CBC, NodeCrypto GCM) prototype kid injection prevention', () => {
		it('rejects forged kid: "toString" envelopes in empty keyring + defaultKey setup across all AES providers', async () => {
			// 1. CWebCryptoEncryptionProvider (AES-GCM)
			const attackerGcm = new CWebCryptoEncryptionProvider(OBJECT_PROTOTYPE_TOSTRING_RESULT, {
				kdf: 'pbkdf2',
				kdfIterations: 1000,
				kid: 'toString'
			})
			const forgedGcmEnv = await attackerGcm.encryptValue('FORGED-GCM', { kid: 'toString' })

			const victimGcmEmptyKeyring = new CWebCryptoEncryptionProvider('real-secret-passphrase', {
				keys: {},
				kdf: 'pbkdf2',
				kdfIterations: 1000
			})
			await expect(victimGcmEmptyKeyring.decryptValue(forgedGcmEnv)).rejects.toThrow(/Unauthorized key/)
			await expect(victimGcmEmptyKeyring.decrypt(forgedGcmEnv)).rejects.toThrow(/Unauthorized key/)

			// Positive companion: legitimate envelope without kid still decrypts with defaultKey
			const legitGcmNoKid = await new CWebCryptoEncryptionProvider('real-secret-passphrase', {
				kdf: 'pbkdf2',
				kdfIterations: 1000
			}).encryptValue('LEGIT-GCM')
			expect(await victimGcmEmptyKeyring.decryptValue(legitGcmNoKid)).toBe('LEGIT-GCM')

			// 2. CWebCryptoAESCBCProvider (AES-CBC + HMAC)
			const attackerCbc = new CWebCryptoAESCBCProvider(OBJECT_PROTOTYPE_TOSTRING_RESULT, {
				kdf: 'pbkdf2',
				kdfIterations: 1000,
				kid: 'toString'
			})
			const forgedCbcEnv = await attackerCbc.encryptValue('FORGED-CBC', { kid: 'toString' })

			const victimCbcEmptyKeyring = new CWebCryptoAESCBCProvider('real-secret-passphrase', {
				keys: {},
				kdf: 'pbkdf2',
				kdfIterations: 1000
			})
			await expect(victimCbcEmptyKeyring.decryptValue(forgedCbcEnv)).rejects.toThrow(/Unauthorized key/)

			// Positive companion for CBC
			const legitCbcNoKid = await new CWebCryptoAESCBCProvider('real-secret-passphrase', {
				kdf: 'pbkdf2',
				kdfIterations: 1000
			}).encryptValue('LEGIT-CBC')
			expect(await victimCbcEmptyKeyring.decryptValue(legitCbcNoKid)).toBe('LEGIT-CBC')

			// 3. CNodeCryptoEncryptionProvider (Node.js AES-GCM sync & async)
			const attackerNode = new CNodeCryptoEncryptionProvider(OBJECT_PROTOTYPE_TOSTRING_RESULT, {
				kdf: 'pbkdf2',
				kdfIterations: 1000,
				kid: 'toString'
			})
			const forgedNodeEnv = attackerNode.encryptValueSync('FORGED-NODE', { kid: 'toString' })

			const victimNodeEmptyKeyring = new CNodeCryptoEncryptionProvider('real-secret-passphrase', {
				keys: {},
				kdf: 'pbkdf2',
				kdfIterations: 1000
			})
			await expect(victimNodeEmptyKeyring.decryptValue(forgedNodeEnv)).rejects.toThrow(/Unauthorized key/)
			expect(() => victimNodeEmptyKeyring.decryptValueSync(forgedNodeEnv)).toThrow(/Unauthorized key/)
			expect(() => victimNodeEmptyKeyring.decryptSync({ secret: forgedNodeEnv })).toThrow(/Unauthorized key/)

			// Positive companion for NodeCrypto sync & async
			const legitNodeNoKid = new CNodeCryptoEncryptionProvider('real-secret-passphrase', {
				kdf: 'pbkdf2',
				kdfIterations: 1000
			}).encryptValueSync('LEGIT-NODE')
			expect(victimNodeEmptyKeyring.decryptValueSync(legitNodeNoKid)).toBe('LEGIT-NODE')
			expect(await victimNodeEmptyKeyring.decryptValue(legitNodeNoKid)).toBe('LEGIT-NODE')
		})

		it('rejects all prototype kids, unknown kids in empty keyrings, and prototype activeKid on encrypt', async () => {
			const realKey = await CKeyManager.generateAESKey(256, 'AES-GCM', true)
			const victim = new CWebCryptoEncryptionProvider(realKey, {
				keys: { v1: realKey },
				activeKid: 'v1'
			})

			const legitEnv = await victim.encryptValue('ok-data')
			expect(legitEnv.kid).toBe('v1')
			expect(await victim.decryptValue(legitEnv)).toBe('ok-data')

			// Reject every prototype kid even if ciphertext was produced with realKey
			for (const badKid of PROTOTYPE_KIDS) {
				const forged: IEncryptedPayload = { ...legitEnv, kid: badKid }
				await expect(victim.decryptValue(forged)).rejects.toThrow(/Unauthorized key/)
			}

			// Reject non-own kid when keyring is empty {} + defaultKey
			const emptyKeyringVictim = new CWebCryptoEncryptionProvider(realKey, { keys: {} })
			const unknownKidEnv: IEncryptedPayload = { ...legitEnv, kid: 'non-existent-kid' }
			await expect(emptyKeyringVictim.decryptValue(unknownKidEnv)).rejects.toThrow(/Unauthorized key/)

			// Reject prototype activeKid on outbound encryption
			await expect(
				victim.encryptValue('payload', { activeKid: 'toString' })
			).rejects.toThrow(/Active kid 'toString' not found in keyring keys/)

			// Reject prototype activeKid in CNodeCryptoEncryptionProvider
			const nodeProvider = new CNodeCryptoEncryptionProvider(undefined, {
				keys: { v1: 'real-pass' },
				activeKid: 'toString'
			})
			expect(() => nodeProvider.encryptValueSync('payload')).toThrow(/Active kid 'toString' not found in keyring keys/)
		})
	})

	describe('Asymmetric providers (RSA & ECDH) & keyring helpers prototype kid prevention', () => {
		it('rejects prototype kids in CRSAEncryptionProvider, CECDHEncryptionProvider, and asymmetric keyring helpers', async () => {
			const rsaPair = await CRSAEncryptionProvider.generateKeyPair(2048)
			const ecdhPair = await CECDHEncryptionProvider.generateKeyPair('P-256')

			const rsaProvider = new CRSAEncryptionProvider({
				keys: { k1: rsaPair },
				activeKid: 'k1'
			})
			const ecdhProvider = new CECDHEncryptionProvider({
				keys: { k1: ecdhPair },
				activeKid: 'k1'
			})

			// Positive round-trips
			const rsaEnv = await rsaProvider.encryptValue('rsa-secret')
			expect(rsaEnv.kid).toBe('k1')
			expect(await rsaProvider.decryptValue(rsaEnv)).toBe('rsa-secret')

			const ecdhEnv = await ecdhProvider.encryptValue('ecdh-secret')
			expect(ecdhEnv.kid).toBe('k1')
			expect(await ecdhProvider.decryptValue(ecdhEnv)).toBe('ecdh-secret')

			// Negative: prototype kids rejected by providers and directly by helper
			for (const badKid of ['toString', '__proto__', 'constructor', 'prototype']) {
				await expect(rsaProvider.decryptValue({ ...rsaEnv, kid: badKid })).rejects.toThrow(/Unauthorized key/)
				await expect(ecdhProvider.decryptValue({ ...ecdhEnv, kid: badKid })).rejects.toThrow(/Unauthorized key/)

				await expect(
					resolveAsymmetricPrivateKeyForDecrypt(
						{
							providerLabel: 'CRSAEncryptionProvider',
							algorithmName: 'RSA-OAEP',
							keyRoleLabel: 'private key',
							noKeyLabel: 'RSA private key',
							instanceKeys: { k1: rsaPair },
							instancePrivateKey: rsaPair.privateKey
						},
						{ ...rsaEnv, kid: badKid }
					)
				).rejects.toThrow(/Unauthorized key/)
			}

			// Negative: activeKid pointing to prototype key on outbound public key resolution
			await expect(
				resolveAsymmetricPublicKeyAndKid(
					{
						providerLabel: 'CRSAEncryptionProvider',
						algorithmName: 'RSA-OAEP',
						keyRoleLabel: 'public key',
						noKeyLabel: 'RSA public key',
						instanceKeys: { k1: rsaPair },
						instanceActiveKid: 'toString'
					}
				)
			).rejects.toThrow(/Active kid 'toString' not found in keyring keys/)

			// Negative: inherited prototype keyring entry ignored by helper
			const inheritedKeys = Object.assign(Object.create({ leaked: rsaPair }), { k1: rsaPair })
			await expect(
				resolveAsymmetricPrivateKeyForDecrypt(
					{
						providerLabel: 'CRSAEncryptionProvider',
						algorithmName: 'RSA-OAEP',
						keyRoleLabel: 'private key',
						noKeyLabel: 'RSA private key',
						instanceKeys: inheritedKeys
					},
					{ ...rsaEnv, kid: 'leaked' }
				)
			).rejects.toThrow(/No RSA private key provided/)
		})
	})

	describe('RequestProvider.resolveCipherProvider prototype kid lookup prevention', () => {
		it('ignores Object.prototype keys and inherited keyring entries while resolving legitimate own kids', () => {
			const providerA = new RequestProvider()
			const inheritedKeys = Object.assign(
				Object.create({ leakedKid: 'attacker-key' }),
				{ keyA: 'secret-A' }
			)
			providerA.setEncryption({
				enabled: true,
				keys: inheritedKeys,
				activeKid: 'keyA'
			})

			const providerB = new RequestProvider()
			providerB.setEncryption({
				enabled: true,
				keys: { keyB: 'secret-B' },
				activeKid: 'keyB'
			})

			// Negative: prototype property kids must return undefined (never match enc.keys[kid])
			for (const badKid of PROTOTYPE_KIDS) {
				expect(RequestProvider.resolveCipherProvider(badKid)).toBeUndefined()
			}

			// Positive: own keyring kids resolve the exact matching provider
			const cipherA = RequestProvider.resolveCipherProvider('keyA')
			const cipherB = RequestProvider.resolveCipherProvider('keyB')
			expect(cipherA).toBeDefined()
			expect(cipherB).toBeDefined()
			expect(cipherA).not.toBe(cipherB)

			// Inherited property on providerA must not match providerA or fall back to any other provider
			const fallbackCipher = RequestProvider.resolveCipherProvider('leakedKid')
			expect(fallbackCipher).toBeUndefined()
			providerA.dispose()
			providerB.dispose()
		})
	})

	describe('Blind index keyring validation prototype kid prevention', () => {
		it('rejects prototype activeKid in validateBlindIndexKeyring and accepts valid own activeKid', async () => {
			const hmacKey = await crypto.subtle.generateKey(
				{ name: 'HMAC', hash: 'SHA-256' },
				false,
				['sign', 'verify']
			)

			expect(() =>
				CKeyManager.validateBlindIndexKeyring({
					activeKid: 'toString',
					keys: {
						v1: { key: hmacKey, status: 'active' }
					}
				})
			).toThrow(/ERR_BIDX_KEYRING_INVALID/)

			expect(() =>
				CKeyManager.validateBlindIndexKeyring({
					activeKid: 'v1',
					keys: {
						v1: { key: hmacKey, status: 'active' }
					}
				})
			).not.toThrow()
		})
	})
})
