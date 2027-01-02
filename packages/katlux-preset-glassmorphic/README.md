# @katlux/preset-glassmorphic

Translucent, luminous frosted glass preset for Katlux components with backdrop blurring, specular borders, translucent layers, and soft diffusion shadows.

## Installation

```bash
npm install @katlux/preset-glassmorphic
```

## Usage (Nuxt 3)

```ts
// nuxt.config.ts
export default defineNuxtConfig({
	modules: [
		'@katlux/toolkit',
		'@katlux/preset-glassmorphic',
	],
})
```

```ts
// app.config.ts
export default defineAppConfig({
	katluxToolkit: {
		presetList: [
			{ name: 'Default', value: 'default' },
			{ name: 'Glassmorphic', value: 'glassmorphic' },
		],
		activePreset: 'glassmorphic',
	},
})
```
