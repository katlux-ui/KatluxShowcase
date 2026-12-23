import { globalStorage } from "../utils/memoryStorage";
import { invalidateNitroApiCache } from "../utils/nitroCache";
import { CServerSessionCache, CApplicationCache } from '@katlux/providers';

// Defines a handler for POST requests to /api/register-user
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

		// 2. Perform server-side logic (e.g., database insertion, hashing)
		const newUser = {
			id: Date.now(), // Simulate generating an ID
			name: body.name,
			email: body.email,
		};
		globalStorage.datatable.push(newUser)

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
			statusMessage: 'Internal Server Error during registration.',
		});
	}
  });