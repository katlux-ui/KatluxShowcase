import { globalStorage } from "../utils/memoryStorage";
import { invalidateNitroApiCache } from "../utils/nitroCache";
import { EDataFilterOperator, type IDataFilter, type TDataRow, CServerSessionCache, CApplicationCache, useFilterLogic } from '@katlux/providers'

const { evaluateFilter } = useFilterLogic()

export default defineEventHandler(async (event) => {
	try {
		// 1. Read and parse the JSON payload from the request body
		const body = await readBody(event);

		// Check if required data is present
		if (!body || !body.name || !body.email) {
			// Use H3's error utility for proper error responses
			throw createError({
				statusCode: 400,
				statusMessage: 'Missing name or email.',
			});
		}
		const filter: IDataFilter = {
			operator: EDataFilterOperator.Equal,
			field: { id: body.id },
			active: true
		}
		const index = globalStorage.datatable.findIndex((row: TDataRow) => {
			return evaluateFilter(filter as IDataFilter, row)
		})

		if (index === -1) {
			throw createError({
				statusCode: 404,
				statusMessage: "Record not found"
			})
		}

		const newUser = {
			id: body.id,
			name: body.name,
			email: body.email,
		};

		globalStorage.datatable[index] = newUser

		try {
			await CServerSessionCache.getInstance().removeByPrefix('/api/exampleDataList', event)
			await CApplicationCache.getInstance().removeByPrefix('/api/exampleDataList', event)
			await invalidateNitroApiCache('exampleDataList')
		} catch {
			// Ignore cache invalidation error
		}
		// 3. Return the response data (H3 automatically converts this to JSON)
		return {
			success: true,
			message: `User '${newUser.name}' registered successfully.`,
			user: {
				id: newUser.id,
				name: newUser.email,
				email: newUser.email,
			}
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