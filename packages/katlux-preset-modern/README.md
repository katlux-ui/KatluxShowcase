# Modern Template - Component Summary

The modern template provides a fresh, contemporary design for KatluxToolkit components with gradients, smooth animations, and enhanced visual feedback.

## Supported Components

### ✅ KButton
- Gradient backgrounds for all button types
- Smooth hover lift animation
- Enhanced shadows for depth
- Icon slot support
- Custom animated loading spinner

### ✅ KCheckbox
- Gradient-filled checkmark on selection
- Smooth check animation with pop effect
- Hover glow effect
- Rounded corners
- Disabled state styling

### ✅ KTextbox
- Clean, minimal design
- Focus ring with brand color
- Animated clear button
- Smooth transitions
- Enhanced placeholder styling

### ✅ KTextarea
- Consistent styling with KTextbox
- Focus ring animation
- Smooth border transitions
- Comfortable padding
- Disabled state support

## Design Features

### Color Palette
- Primary: `#667eea` → `#764ba2` (gradient)
- Focus ring: `rgba(102, 126, 234, 0.1)`
- Borders: `#e5e7eb` (default), `#667eea` (focus)
- Text: `#1f2937` (primary), `#9ca3af` (placeholder)

### Animations
- Cubic-bezier easing: `cubic-bezier(0.4, 0, 0.2, 1)`
- Transition duration: `0.3s` (standard), `0.2s` (quick)
- Transform effects: lift, scale, pop

### Spacing
- Border radius: `10-14px` (depending on component)
- Padding: `12-16px`
- Focus ring: `3px` offset
- Gaps: `8-12px`

## Usage Examples

### KButton with Icon
```vue
<KButton type="primary">
  <template #icon>
    <Icon name="mdi:check" />
  </template>
  Save Changes
</KButton>
```

### KCheckbox
```vue
<KCheckbox v-model="accepted">
  I accept the terms and conditions
</KCheckbox>
```

### KTextbox with Clear
```vue
<KTextbox 
  v-model="searchQuery" 
  placeholder="Search..." 
  :showClear="true"
/>
```

### KTextarea
```vue
<KTextarea 
  v-model="description" 
  placeholder="Enter description..." 
  :rows="6"
/>
```

## Installation

Katlux is a zero-configuration Nuxt module. When you install this preset, the core `@katlux/toolkit` is automatically provisioned for you.

### Option 1: Using Nuxt CLI (Recommended)
```bash
npx nuxi module add @katlux/preset-modern@alpha
```
This single command installs the package and adds it to your `nuxt.config.ts`.

### Option 2: Manual Installation
1. Install via NPM:
```bash
npm install @katlux/preset-modern@alpha
```

2. Register the module in `nuxt.config.ts`:
```ts
export default defineNuxtConfig({
  modules: [
    '@katlux/preset-modern'
  ]
})
```

That's all! Start using Katlux components like `<KButton>` in your Vue files immediately. No imports required.

## Developer Guide

For full documentation and repository access:
- **Developer Guide & Repository**: [https://github.com/katlux-ui/KatluxShowcase](https://github.com/katlux-ui/KatluxShowcase) *(We will open source it soon)*

## Next Components

Coming soon:
- KRadiobox
- KCombobox
- KDatatable
- KModal
- KPanel
- And more...

## License & Trademark Policy

The code in this repository is completely free and open-source under the Apache 2.0 License. 
However, **Katlux™** and the Katlux logo are unregistered trademarks of the Katlux project. 

To protect our users from fraud, you may not use the "Katlux" name or logo to brand your own modified forks, derivative works, or malicious distributions without explicit permission. You are, however, completely free to state "Built with Katlux" in your projects!
