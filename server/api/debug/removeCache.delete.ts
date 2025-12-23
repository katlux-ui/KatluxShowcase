import { defineEventHandler, readBody } from 'h3'
import { CacheProviderFactory } from '~/components/NUIToolkit/services/CacheProvider/CacheProviderFactory'
import { ECacheStrategy } from '~/components/NUIToolkit/services/types'

export default defineEventHandler(async (event) => {
	const body = await readBody(event)
	const { strategy, key } = body

	if (!strategy || !key) {
		return { success: false, message: 'Missing strategy or key' }
	}

	try {
		const provider = CacheProviderFactory.getProvider(strategy as ECacheStrategy)
		if (!provider) {
			return { success: false, message: 'Invalid strategy' }
		}

		// Pass the H3Event as nuxtApp context for cookie/session management
		await provider.remove(key, event)

		return { success: true }
	} catch (e: any) {
		return { success: false, message: e.message }
	}
})
