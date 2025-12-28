import { defineEventHandler, readBody, createError } from 'h3'
import { CacheProviderFactory } from '~/components/NUIToolkit/services/CacheProvider/CacheProviderFactory'
import { ECacheStrategy } from '~/components/NUIToolkit/services/types'

export default defineEventHandler(async (event) => {
	// Accept only DELETE (as per client expectation)
	if (event.method !== 'DELETE') {
		throw createError({
			statusCode: 405,
			statusMessage: 'Method Not Allowed'
		})
	}

	const body = await readBody(event)
	const { strategy, key } = body

	if (!strategy || !key) {
		throw createError({
			statusCode: 400,
			statusMessage: 'Strategy and Key are required'
		})
	}

	try {
		const provider = CacheProviderFactory.getProvider(strategy as ECacheStrategy)
		if (provider) {
			await provider.remove(key, event)
			return { success: true }
		} else {
			throw createError({
				statusCode: 400,
				statusMessage: `Invalid cache strategy: ${strategy}`
			})
		}
	} catch (e) {
		throw createError({
			statusCode: 500,
			statusMessage: `Failed to remove cache: ${e instanceof Error ? e.message : String(e)}`
		})
	}
})
