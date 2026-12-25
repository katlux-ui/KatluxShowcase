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

		let filter: IDataFilter;

		if (Array.isArray(body.id)) {
			filter = {
				operator: EDataFilterOperator.Or,
				field: body.id.map((id: string | number) => ({
					operator: EDataFilterOperator.Equal,
					field: { id: id },
					active: true
				})),
				active: true
			}
		} else {
			filter = {
				operator: EDataFilterOperator.Equal,
				field: { id: body.id },
				active: true
			}
		}

		// Remove data according to the filter
		const originalLength = globalStorage.treeData.length;
		// We want to keep rows that DO NOT match the filter (i.e., are NOT in the list of IDs to delete)
		globalStorage.treeData = globalStorage.treeData.filter((row: TDataRow) => !evaluateFilter(filter, row));

		const removedCount = originalLength - globalStorage.treeData.length;
		if (removedCount === 0) {
			throw createError({
				statusCode: 404,
				statusMessage: "No matching record to delete"
			});
		}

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
			message: `${removedCount} record(s) deleted successfully.`
		};

	} catch (error) {
		// Handle specific errors or return a generic 500
		if (error && typeof error === 'object' && 'statusCode' in error) {
			throw error;
		}
		throw createError({
			statusCode: 500,
			statusMessage: 'Internal Server Error during deletion.',
		});
	}
});
