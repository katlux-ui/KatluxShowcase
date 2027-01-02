# @katlux/preset-old-school

90s/Y2K retro desktop OS preset for Katlux components with beveled 3D inset/outset borders, tactile depressed active buttons, square corners (`border-radius: 0px`), and classic high-contrast navy/teal title bars.

## Installation

```bash
npm install @katlux/preset-old-school
```

## Usage (Nuxt 3)

```ts
// nuxt.config.ts
export default defineNuxtConfig({
	modules: [
		'@katlux/toolkit',
		'@katlux/preset-old-school',
	],
})
```

```ts
// app.config.ts
export default defineAppConfig({
	katluxToolkit: {
		presetList: [
			{ name: 'Default', value: 'default' },
			{ name: 'Old-School', value: 'old-school' },
		],
		activePreset: 'old-school',
	},
})
```

## Token-Only Styling (Unified Contract)

`@katlux/preset-old-school` is a **100% pure token-only preset** — it contains zero global CSS selector overrides and configures its 90s/Y2K aesthetic through the standard `@katlux/toolkit` design tokens:

| Variable | Value in `old-school` | Purpose |
| --- | --- | --- |
| `--bevel-highlight` | `#dfdfdf` | Inner 3D bevel highlight color used in shadow tokens |
| `--button-border-width` | `2px` | Chunky button border width |
| `--button-border-color` | `var(--border-color-light) var(--border-color-dark) var(--border-color-dark) var(--border-color-light)` | 4-sided raised bevel border |
| `--button-active-border-color` | `var(--border-color-dark) var(--border-color-light) var(--border-color-light) var(--border-color-dark)` | Inverted sunken bevel on `:active` |
| `--button-shadow` | `inset 1px 1px 0 var(--bevel-highlight), inset -1px -1px 0 var(--border-color-medium)` | Inner raised bevel shadow |
| `--button-active-shadow` | `inset 1px 1px 0 var(--border-color-medium), inset -1px -1px 0 var(--bevel-highlight)` | Inner pressed bevel shadow |
| `--button-active-transform` | `translate(1px, 1px)` | Tactile button press shift |
| `--button-focus-outline` | `1px dotted var(--neutral-900)` | Classic dotted keyboard focus ring |
| `--panel-border-width` | `2px` | Beveled panel and modal border width |
| `--panel-border-color` | `var(--border-color-light) var(--border-color-dark) var(--border-color-dark) var(--border-color-light)` | Raised 3D window frame border |
| `--panel-header-bg` | `linear-gradient(90deg, var(--primary-500), #1084d0)` | Classic navy/teal gradient title bar |
| `--panel-header-color` | `var(--font-color-light)` | Crisp white title bar text |
| `--input-shadow` | `inset 1px 1px 0 var(--border-color-dark), inset -1px -1px 0 var(--bevel-highlight)` | Sunken white well effect on inputs |

### Overriding Example

Because everything uses standard toolkit tokens, you can stack a custom preset cleanly on top (`activePreset: ['my-brand', 'old-school']`):

```scss
/* presets/my-brand/assets/scss/css-variables.scss */
[data-preset~="my-brand"] {
	--panel-header-bg: linear-gradient(90deg, #004d40, #00897b);
	--button-border-width: 3px;
}
```
