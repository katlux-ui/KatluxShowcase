import { defineEventHandler, readBody } from 'h3'
import encryptedDataListGetHandler from './encryptedDataList.get'

/**
 * POST JSON-body query endpoint for `/api/encryptedDataList`.
 * Keeps blind-index tokens, trigram arrays, and range-bucket labels out of URLs and access logs.
 */
export default defineEventHandler(async (event) => {
	const body = await readBody(event).catch(() => ({}))
	const postEvent = Object.assign(Object.create(event), {
		query: body && typeof body === 'object' ? body : {}
	})
	return encryptedDataListGetHandler(postEvent)
})
