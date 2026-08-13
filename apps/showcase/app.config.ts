export default defineAppConfig({
	katluxToolkit: {
		presetList: [
			{ name: 'Default', value: 'default' },
			{ name: 'Modern', value: 'modern' },
			{ name: 'Dark', value: 'dark' },
			{ name: 'Dark over Modern', value: ['dark', 'modern'] }
		],
		activePreset: 'default',
	},
})
