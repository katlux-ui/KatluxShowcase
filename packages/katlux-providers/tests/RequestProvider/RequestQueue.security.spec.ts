import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { RequestQueue, SENSITIVE_HEADER_KEYS } from '#providers/RequestProvider/RequestQueue'
import { RequestProvider } from '#providers/RequestProvider/RequestProvider'
import { EQueueStorage } from '#providers/types'
import { QueueStorageFactory } from '#providers/RequestProvider/QueueStorageFactory'

describe('RequestQueue Security & Sensitive Headers', () => {
	beforeEach(() => {
		RequestQueue._reset()
		RequestQueue.setStorageBackend(EQueueStorage.Memory)
	})

	afterEach(() => {
		vi.restoreAllMocks()
	})

	it('strips sensitive headers before persisting to queue storage', async () => {
		const id = await RequestQueue.enqueue({
			url: '/api/secure-action',
			method: 'POST',
			tags: ['secure'],
			label: 'Secure Action',
			options: {
				headers: {
					'Authorization': 'Bearer super-secret-jwt-token',
					'authorization': 'Bearer lowercase-token',
					'Cookie': 'sessionId=abc123secret',
					'cookie': 'sessionId=lower',
					'Set-Cookie': 'auth=token',
					'X-CSRF-Token': 'csrf-12345',
					'Content-Type': 'application/json',
					'X-Request-Id': 'req-98765'
				},
				body: { data: 'test' }
			}
		})

		const queue = RequestQueue.getQueue()
		expect(queue).toHaveLength(1)

		const item = queue[0]
		expect(item.id).toBe(id)

		expect(item.options.headers).toBeDefined()
		const headers = item.options.headers!

		// Sensitive headers must not exist in options.headers
		for (const key of SENSITIVE_HEADER_KEYS) {
			expect(headers[key]).toBeUndefined()
			expect(headers[key.toLowerCase()]).toBeUndefined()
			expect(headers[key.toUpperCase()]).toBeUndefined()
		}

		// Non-sensitive headers must be preserved
		expect(headers['Content-Type']).toBe('application/json')
		expect(headers['X-Request-Id']).toBe('req-98765')

		// Verify underlying persistent storage does not contain sensitive tokens
		const adapter = QueueStorageFactory.getAdapter(EQueueStorage.Memory)
		const savedQueue = await adapter.loadQueue()
		expect(savedQueue).toHaveLength(1)
		const serialized = JSON.stringify(savedQueue)
		expect(serialized).not.toContain('super-secret-jwt-token')
		expect(serialized).not.toContain('sessionId=abc123secret')
		expect(serialized).not.toContain('csrf-12345')
	})

	it('forwards cookies dynamically via credentials include at flush execution time', async () => {
		const fetchMock = vi.fn().mockResolvedValue({ success: true })
		;(globalThis as any).$fetch = fetchMock

		// Simulate browser environment with document.cookie
		const originalDocument = globalThis.document
		try {
			;(globalThis as any).document = {
				cookie: 'active_session=fresh_session_token_xyz'
			}

			await RequestQueue.enqueue({
				url: '/api/update-profile',
				method: 'POST',
				tags: ['profile'],
				label: 'Update Profile',
				options: {
					headers: {
						'Authorization': 'Bearer stale-token-stripped',
						'Content-Type': 'application/json'
					},
					body: { name: 'Alice' }
				}
			})

			await RequestQueue.flushAll()

			expect(fetchMock).toHaveBeenCalledTimes(1)
			const [calledUrl, calledOptions] = fetchMock.mock.calls[0]
			expect(calledUrl).toBe('/api/update-profile')
			expect(calledOptions.headers['Content-Type']).toBe('application/json')
			// Dynamic cookie was regenerated at flush execution time natively via fetch credentials
			expect(calledOptions.credentials).toBe('include')
			expect(calledOptions.headers['cookie']).toBeUndefined()
			// Stale token was not sent
			expect(calledOptions.headers['Authorization']).toBeUndefined()
		} finally {
			;(globalThis as any).document = originalDocument
			delete (globalThis as any).$fetch
		}
	})

	it('injects dynamic Authorization and CSRF tokens via setHeaderProvider upon flush', async () => {
		const fetchMock = vi.fn().mockResolvedValue({ success: true })
		;(globalThis as any).$fetch = fetchMock

		try {
			RequestQueue.setHeaderProvider(async () => {
				return {
					'Authorization': 'Bearer fresh-runtime-jwt-token',
					'X-CSRF-Token': 'fresh-csrf-token'
				}
			})

			await RequestQueue.enqueue({
				url: '/api/protected-resource',
				method: 'POST',
				tags: ['protected'],
				label: 'Protected Resource',
				options: {
					headers: {
						'Authorization': 'Bearer stripped-stale-token',
						'Content-Type': 'application/json'
					},
					body: { value: 42 }
				}
			})

			await RequestQueue.flushAll()

			expect(fetchMock).toHaveBeenCalledTimes(1)
			const [calledUrl, calledOptions] = fetchMock.mock.calls[0]
			expect(calledUrl).toBe('/api/protected-resource')
			expect(calledOptions.headers['Content-Type']).toBe('application/json')
			expect(calledOptions.headers['Authorization']).toBe('Bearer fresh-runtime-jwt-token')
			expect(calledOptions.headers['X-CSRF-Token']).toBe('fresh-csrf-token')
		} finally {
			delete (globalThis as any).$fetch
		}
	})

	it('encrypts mutation body before persisting to queue storage when encryption is enabled', async () => {
		const fetchMock = vi.fn().mockResolvedValue({ success: true })
		;(globalThis as any).$fetch = fetchMock

		try {
			const rp = new RequestProvider()
			rp.setQueue(true)
			rp.setEncryption({
				enabled: true,
				key: 'test-secret-key-32-chars-long!!'
			})

			await rp.registerRequest('/api/patients/records', {
				method: 'POST',
				body: {
					patientName: 'Jane Doe',
					ssn: '123-45-6789',
					diagnosis: 'Confidential Diagnosis'
				},
				tags: ['patients']
			})

			const queue = RequestQueue.getQueue('patients')
			expect(queue).toHaveLength(1)

			const queuedItem = queue[0]
			const queuedBody = queuedItem.options.body as {
				patientName?: unknown
				ssn?: unknown
				diagnosis?: unknown
				__encrypted?: boolean
				ciphertext?: string
				iv?: string
			}

			// Plaintext PII must NOT exist in the queued body!
			expect(queuedBody).toBeDefined()
			expect(queuedBody.patientName).toBeUndefined()
			expect(queuedBody.ssn).toBeUndefined()
			expect(queuedBody.diagnosis).toBeUndefined()

			// Must be encrypted envelope
			expect(queuedBody.__encrypted).toBe(true)
			expect(typeof queuedBody.ciphertext).toBe('string')
			expect(typeof queuedBody.iv).toBe('string')

			// Verify underlying storage does not contain any plaintext PII
			const adapter = QueueStorageFactory.getAdapter(EQueueStorage.Memory)
			const savedQueue = await adapter.loadQueue()
			const serialized = JSON.stringify(savedQueue)
			expect(serialized).not.toContain('Jane Doe')
			expect(serialized).not.toContain('123-45-6789')
			expect(serialized).not.toContain('Confidential Diagnosis')

			// Verify that flushing sends the encrypted body over the wire
			await RequestQueue.flushAll()
			expect(fetchMock).toHaveBeenCalledTimes(1)
			const [calledUrl, calledOptions] = fetchMock.mock.calls[0]
			expect(calledUrl).toBe('/api/patients/records')
			expect(calledOptions.body.__encrypted).toBe(true)
			expect(calledOptions.body.ciphertext).toBe(queuedBody.ciphertext)
		} finally {
			delete (globalThis as any).$fetch
		}
	})
})
