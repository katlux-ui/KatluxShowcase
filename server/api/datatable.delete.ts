import { globalStorage } from "../utils/memoryStorage";
import { EDataFilterOperator, type IDataFilter, type TDataRow } from '~/components/UIToolkit/presentation/UIDatatable/types'
import { useFilterLogic } from '~/components/UIToolkit/composables/useFilterLogic'

const { evaluateFilter } = useFilterLogic()

export default defineEventHandler(async (event) => {
	try {
		// 1. Read and parse the JSON payload from the request body
		const body = await readBody(event);

		// Check if required data is present
		if (!body || !body.id) {
			// Use H3's error utility for proper error responses
			throw createError({
				statusCode: 400,
				statusMessage: 'Missing id.',
			});
		}
		const filter: IDataFilter = {
			operator: EDataFilterOperator.Equal,
			field: {id: body.id},
			active: true
		}

		// Remove data according to the filter
		const originalLength = globalStorage.datatable.length;
		console.log(originalLength)
		globalStorage.datatable = globalStorage.datatable.filter((row: TDataRow) => !evaluateFilter(filter as IDataFilter, row));
		const removedCount = originalLength - globalStorage.datatable.length;
		console.log(globalStorage.datatable)
		if (removedCount === 0) {
			throw createError({
				statusCode: 404,
				statusMessage: "No matching record to delete"
			});
		}

		// 3. Return the response data (H3 automatically converts this to JSON)
		return {
			success: true,
			message: `User '${body.name}' deleted successfully.`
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