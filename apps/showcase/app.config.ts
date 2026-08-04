export default defineAppConfig({
	katluxToolkit: {
		// Active preset name - can be changed at runtime
		// Options: 'default', 'modern', or your custom preset name
		presetList: [
			{ name: 'Default', value: 'default' },
			{ name: 'Modern', value: 'modern' },
			{ name: 'Dark', value: 'dark' }
		],
		activePreset: 'default',
	},
})
