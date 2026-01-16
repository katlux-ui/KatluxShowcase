export default defineNuxtRouteMiddleware((to) => {
	if (to.path.startsWith('/components') || to.path.startsWith('/directives')) {
		setPageLayout('components')
	} else if (to.path.startsWith('/providers')) {
		setPageLayout('providers')
	} else if (to.path.startsWith('/templates')) {
		setPageLayout('templates')
	} else {
		setPageLayout('default')
	}
})
