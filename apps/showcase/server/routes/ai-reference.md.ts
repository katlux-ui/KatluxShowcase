export default defineEventHandler(async (event) => {
	// Legacy endpoint for monolithic reference. Redirects to modular skills index.
	return sendRedirect(event, '/ai-reference', 301)
})
