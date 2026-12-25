import { globalStorage } from "../utils/memoryStorage";
import { invalidateNitroApiCache } from "../utils/nitroCache";
import { EDataFilterOperator, type IDataFilter, type TDataRow, CServerSessionCache, CApplicationCache, useFilterLogic } from '@katlux/providers'

const { evaluateFilter } = useFilterLogic()

export default defineEventHandler(async (event) => {
	try {
		// 1. Read and parse the JSON payload from the request body
		const body = await readBody(event);

		// Check if required data is present
		if (!body || body.id === undefined) {
			// Use H3's error utility for proper error responses
			throw createError({
				statusCode: 400,
				statusMessage: 'Missing id.',
			});
		}

		const filter: IDataFilter = {
			operator: EDataFilterOperator.Equal,
			field: { id: body.id },
			active: true
		}
		const index = globalStorage.treeData.findIndex((row: TDataRow) => {
			return evaluateFilter(filter as IDataFilter, row)
		})

		if (index === -1) {
			throw createError({
				statusCode: 404,
				statusMessage: "Record not found"
			})
		}

		// Merge existing data with updates
		const existingItem = globalStorage.treeData[index];
		const updatedItem = {
			id: body.id,
			parentId: body.parentId !== undefined ? body.parentId : existingItem.parentId,
			name: body.name ?? existingItem.name,
			size: body.size ?? existingItem.size,
			type: body.type ?? existingItem.type,
			modified: body.modified ?? new Date().toISOString().split('T')[0],
		};

		globalStorage.treeData[index] = updatedItem;

		// 3. Clear server cache for this resource group
		try {
			await CServerSessionCache.getInstance().removeByPrefix('/api/treeDataList', event)
			await CApplicationCache.getInstance().removeByPrefix('/api/treeDataList', event)
			await invalidateNitroApiCache('treeDataList')
		} catch {
			// Ignore cache invalidation error
		}

		// 4. Return the response data (H3 automatically converts this to JSON)
		return {
			success: true,
			message: `Item '${updatedItem.name}' updated successfully.`,
			item: updatedItem
		};

	} catch (error) {
		// Handle specific errors or return a generic 500
		if (error && typeof error === 'object' && 'statusCode' in error) {
			throw error;
		}
		throw createError({
			statusCode: 500,
			statusMessage: 'Internal Server Error during update.',
		});
	}
});
