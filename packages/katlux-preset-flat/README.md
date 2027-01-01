# @katlux/preset-flat

Minimalist Flat Design 2.0 preset for Katlux components with zero drop-shadow elevation, crisp 1px borders, bold solid color blocks, and distraction-free typography.

## Installation

```bash
npm install @katlux/preset-flat
```

## Usage (Nuxt 3)

```ts
// nuxt.config.ts
export default defineNuxtConfig({
	modules: [
		'@katlux/toolkit',
		'@katlux/preset-flat',
	],
})
```

```ts
// app.config.ts
export default defineAppConfig({
	katluxToolkit: {
		presetList: [
			{ name: 'Default', value: 'default' },
			{ name: 'Flat', value: 'flat' },
		],
		activePreset: 'flat',
	},
})
```
