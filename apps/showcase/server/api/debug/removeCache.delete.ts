import { defineEventHandler, readBody, createError } from 'h3'
import { CacheProviderFactory } from '@katlux/providers'
import { ECacheStrategy } from '@katlux/providers'

export default defineEventHandler(async (event) => {
	// Guard: never expose cache manipulation in production environments
	const meta = import.meta as unknown as { dev?: boolean }
	if (process.env.NODE_ENV === 'production' || (typeof meta.dev !== 'undefined' && !meta.dev)) {
		throw createError({
			statusCode: 404,
			statusMessage: 'Not Found'
		})
	}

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
		const provider = await CacheProviderFactory.getProvider(strategy as ECacheStrategy)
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
