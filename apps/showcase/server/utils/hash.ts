export function generateETag(data: unknown): string {
	try {
		const str = typeof data === 'string' ? data : JSON.stringify(data)
		let hash = 5381
		for (let i = 0; i < str.length; i++) {
			hash = ((hash << 5) + hash) + str.charCodeAt(i)
		}
		return `W/"${(hash >>> 0).toString(16)}-${str.length}"`
	} catch {
		return `W/"${Date.now()}"`
	}
}
