import { type IDataResult, CSessionCache } from '@katlux/providers'
import { createHash } from 'node:crypto'

// Scatter data: { id, x, y, size, label }
function generateScatter(count: number) {
	const clusters = [
		{ cx: 20, cy: 30, name: 'Region A' },
		{ cx: 60, cy: 70, name: 'Region B' },
		{ cx: 80, cy: 20, name: 'Region C' },
		{ cx: 40, cy: 60, name: 'Region D' },
		{ cx: 90, cy: 85, name: 'Region E' }
	]
	return Array.from({ length: count }, (_, i) => {
		const cl = clusters[i % clusters.length]
		return {
			id: i + 1,
			x: Math.round((cl.cx + (Math.random() - 0.5) * 25) * 10) / 10,
			y: Math.round((cl.cy + (Math.random() - 0.5) * 25) * 10) / 10,
			size: Math.round(1 + Math.random() * 30),
			series: cl.name,
			label: `Point ${i + 1}`
		}
	})
}

const SMALL_DATA = generateScatter(50)
const LARGE_DATA = generateScatter(5000)

export default defineEventHandler(async (event) => {
	const query = getQuery(event)
	const size = query.size === 'large' ? 'large' : 'small'
	const cacheKey = `/api/charts/scatter?size=${size}`
	const cacheProvider = CSessionCache.getInstance()

	let resultData: IDataResult | null = null
	if (cacheProvider) resultData = await cacheProvider.get(cacheKey, event) as IDataResult | null

	if (!resultData) {
		const allData = size === 'large' ? LARGE_DATA : SMALL_DATA
		const pageNumber = query.pageNumber ? parseInt(query.pageNumber as string) : undefined
		const pageSize = query.pageSize ? parseInt(query.pageSize as string) : undefined

		if (pageNumber !== undefined && pageSize !== undefined) {
			const start = (pageNumber - 1) * pageSize
			resultData = { rows: allData.slice(start, start + pageSize), rowCount: allData.length }
		} else {
			resultData = { rows: allData, rowCount: allData.length }
		}
		if (cacheProvider) await cacheProvider.set(cacheKey, resultData, 60 * 60 * 1000, event)
	}

	const etag = createHash('md5').update(JSON.stringify(resultData)).digest('hex')
	setResponseHeader(event, 'ETag', etag)
	setResponseHeader(event, 'Cache-Control', 'no-cache')
	const ifNoneMatch = getRequestHeader(event, 'if-none-match')
	if (ifNoneMatch === etag) { setResponseStatus(event, 304); return '' }

	return resultData
})
