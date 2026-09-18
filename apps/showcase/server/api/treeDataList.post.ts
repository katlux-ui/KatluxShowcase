import { globalStorage } from "../utils/memoryStorage";
import { CServerSessionCache, CApplicationCache } from '@katlux/providers';

// Defines a handler for POST requests to /api/treeDataList
export default defineEventHandler(async (event) => {
	try {
		// 1. Read and parse the JSON payload from the request body
		const body = await readBody(event);

		// Check if required data is present
		if (!body || !body.name || !body.type) {
			// Use H3's error utility for proper error responses
			throw createError({
				statusCode: 400,
				statusMessage: 'Missing name or type.',
			});
		}

		// 2. Generate a new ID (find max id and increment)
		const maxId = globalStorage.treeData.reduce((max, item) => Math.max(max, item.id as number || 0), 0);

		const newItem = {
			id: maxId + 1,
			parentId: body.parentId ?? null,
			name: body.name,
			size: body.size ?? '-',
			type: body.type,
			modified: body.modified ?? new Date().toISOString().split('T')[0],
		};

		globalStorage.treeData.push(newItem);

		// 3. Clear server cache for this resource group
		const cacheProvider = CServerSessionCache.getInstance()
		await cacheProvider.removeByPrefix('/api/treeDataList', event)

		const appCache = CApplicationCache.getInstance()
		await appCache.removeByPrefix('/api/treeDataList', event)

		// 4. Return the response data (H3 automatically converts this to JSON)
		return {
			success: true,
			message: `Item '${newItem.name}' created successfully.`,
			item: newItem
		};

	} catch (error) {
		// Handle specific errors or return a generic 500
		if (error && typeof error === 'object' && 'statusCode' in error) {
			throw error;
		}
		throw createError({
			statusCode: 500,
			statusMessage: 'Internal Server Error during creation.',
		});
	}
});
