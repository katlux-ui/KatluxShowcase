# NUIToolkit Templating System - Usage Guide

This guide shows you how to use the NUIToolkit templating system to customize component appearance while keeping their logic intact.

## Quick Start

### 1. Current State

The following components now support templating:
- **UIButton** - Buttons with various types and sizes
- **UICheckbox** - Checkboxes with custom styling
- **UITextbox** - Text input fields with clear button
- **UITextarea** - Multi-line text areas

### 2. Available Templates

- **default** - The original UIButton design
- **modern** - A new template with gradients, shadows, and smooth animations

### 3. How to Switch Templates

To use a custom template, update your `app.config.ts`:

```typescript
export default defineAppConfig({
  nuitoolkit: {
    activeTemplate: 'modern', // Change from 'default' to 'modern'
  },
})
```

### 4. Restart Your Dev Server

After changing the template, restart your Nuxt dev server:

```bash
npm run dev
```

All UIButton components in your app will now use the modern template!

## Template Structure

Templates are located in the `~/templates/{templateName}/` directory with component-specific folders:

```
templates/
└── modern/
    ├── UIButton/
    │   ├── UIButton.pug
    │   └── UIButton.scss
    ├── UICheckbox/
    │   ├── UICheckbox.pug
    │   └── UICheckbox.scss
    ├── UITextbox/
    │   ├── UITextbox.pug
    │   └── UITextbox.scss
    └── UITextarea/
        ├── UITextarea.pug
        └── UITextarea.scss
```

## Creating Your Own Template

### Step 1: Create Template Directory

```bash
mkdir -p templates/my-custom-theme
```

### Step 2: Create Component Template Files

Each component gets its own folder with a `.vue` file.
Since we use Vue 3.5+, we can use `defineModel` to simplify the code significantly.

Create `templates/my-custom-theme/UIButton/UIButton.vue`:

```vue
<template lang="pug">
// Your custom markedown structure
button.UIButton.my-custom(:class="buttonClasses" @click="onClick")
  slot
</template>

<script lang="ts" setup>
// Use defineModel for two-way binding if needed, or simple props
const props = defineProps<{
  buttonClasses: any
  onClick: (e: MouseEvent) => void
  // ... other props
}>()
</script>

<style lang="scss" scoped>
.UIButton.my-custom {
  // Your custom styles here
  background-color: #your-color;
  border-radius: 8px;
  padding: 10px 20px;
}
</style>
```

For **UITextarea**, it's even simpler:

```vue
<template lang="pug">
textarea.my-textarea(v-model="text" :placeholder="placeholder" :rows="rows")
</template>

<script lang="ts" setup>
// Automatically handles props and emits for v-model
const text = defineModel<string>('text')

defineProps<{
  placeholder: string
  rows: number
}>()
</script>
```

### Step 3: Activate Your Template

Update `app.config.ts`:

```typescript
export default defineAppConfig({
  nuitoolkit: {
    activeTemplate: 'my-custom-theme',
  },
})
```

## Important Rules for Custom Templates

1.  **Each component must have its own folder**
    *   For UIButton: `templates/{templateName}/UIButton/`
    *   File inside: `UIButton.vue`

2.  **Template files must match component names exactly**
    *   `UIButton.vue`, `UITextarea.vue`
    *   Case-sensitive!

3.  **Templates are standard Vue SFCs**
    *   You can use `<script setup>`, `<template>`, and `<style scoped>`.
    *   We recommend using `defineModel` for clean code.

4.  **Templates must use the same props/slots as default**
    *   Check the global component or default template to see available props.

## Modern Template Features

The modern template includes:

- **Gradient backgrounds** for all button types
- **Smooth hover animations** with lift effect
- **Enhanced shadows** for depth
- **Icon slot support** for adding icons to buttons
- **Custom loading spinner** with animation

### Using the Modern Template with Icons

```vue
<UIButton type="primary">
  <template #icon>
    <Icon name="mdi:check" />
  </template>
  Click Me
</UIButton>
```

## Switching Between Templates at Runtime

You can switch templates programmatically:

```typescript
const appConfig = useAppConfig()
appConfig.nuitoolkit.activeTemplate = 'modern'
```

Note: You may need to refresh the page for changes to take effect.

## Troubleshooting

### Template not loading?

1. Check that template files exist in `templates/{templateName}/`
2. Verify file names match exactly (case-sensitive)
3. Restart your dev server
4. Check browser console for errors

### Styles not applying?

1. Make sure SCSS syntax is correct
2. Check that you're using the correct class names
3. Verify SCSS variables are available (from NUIToolkit)

## Next Steps

More components will be made templateable soon! The same pattern will apply to:
- UICheckbox
- UITextbox
- UIDatatable, UIBulkActions, UIDataIterator, UIPagination
- And more...
