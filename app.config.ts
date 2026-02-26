export default defineAppConfig({
	katluxToolkit: {
		// Active template name - can be changed at runtime
		// Options: 'default', 'modern', or your custom template name
		templateList: [
			{ name: 'Default', value: 'default' },
			{ name: 'Modern', value: 'modern' }
		],
		activeTemplate: 'default',
	},
})
