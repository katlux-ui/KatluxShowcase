export default defineAppConfig({
	katluxToolkit: {
		presetList: [
			{ name: 'Default', value: 'default' },
			{ name: 'Modern', value: 'modern' },
			{ name: 'Dark', value: 'dark' },
			{ name: 'Dark over Modern', value: ['dark', 'modern'] },
			{ name: 'Flat', value: 'flat' },
			{ name: 'Glassmorphic', value: 'glassmorphic' },
			{ name: 'Glassmorphic over Modern', value: ['glassmorphic', 'modern'] },
			{ name: 'Old-School', value: 'old-school' }
		],
		activePreset: 'default',
	},
	katluxProviders: {
		locale: 'en-US',
	},
})
