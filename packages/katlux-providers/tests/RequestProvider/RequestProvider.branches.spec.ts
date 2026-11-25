import { describe, it, expect, vi } from 'vitest'
import { RequestProvider } from '../../services/RequestProvider/RequestProvider'
import { ECacheStrategy } from '../../services/types'

describe('RequestProvider branch coverage', () => {
	it('handles cacheStrategy, cacheLifetime, encryption, and onDataReceived', () => {
		const rp = new RequestProvider()
		rp.setCacheProvider(ECacheStrategy.Memory)
		rp.setCacheLifetime(5000)
		rp.setEncryption({ enabled: true, key: 'secret-key-123456' } as any)

		const cb = vi.fn()
		rp.onDataReceived(cb)
		expect(rp.cacheProvider).toBeDefined()
	})
})

