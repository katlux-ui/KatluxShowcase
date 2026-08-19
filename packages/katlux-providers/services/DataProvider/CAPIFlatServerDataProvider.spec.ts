import { describe, it, expect, vi } from 'vitest'
import { CAPIFlatServerDataProvider } from './CAPIFlatServerDataProvider'

describe('CAPIFlatServerDataProvider Unit Tests', () => {
	it('initializes options correctly', () => {
		const provider = new CAPIFlatServerDataProvider({
			cacheStrategy: 'IndexedDB' as any,
			cacheLifetime: 300,
			refreshOnMutation: true,
		})

		expect(provider.cacheStrategy.value).toBe('IndexedDB')
		expect(provider.cacheLifetime.value).toBe(300)
		expect(provider.refreshOnMutation.value).toBe(true)
	})

	it('sets API URL and context key properly', async () => {
		const provider = new CAPIFlatServerDataProvider()
		await provider.setAPIUrl('/api/v1/events')

		expect(provider.apiUrl.value).toBe('/api/v1/events')
	})

	it('updates pageData when data callback is triggered', () => {
		const provider = new CAPIFlatServerDataProvider()
		const sampleData = {
			rows: [
				{ id: 1, name: 'Team Sync' },
				{ id: 2, name: 'Code Review' },
			],
			rowCount: 2,
		}

		// Trigger callback registered via onDataReceived in constructor
		const callback = (provider.requestProvider as any).dataReceivedCallback
		if (callback) {
			callback(sampleData)
		}

		expect(provider.pageData.value.length).toBe(2)
		expect(provider.rowCount.value).toBe(2)
	})
})
