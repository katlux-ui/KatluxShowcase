# Modern Template - Component Summary

The modern template provides a fresh, contemporary design for NUIToolkit components with gradients, smooth animations, and enhanced visual feedback.

## Supported Components

### ✅ UIButton
- Gradient backgrounds for all button types
- Smooth hover lift animation
- Enhanced shadows for depth
- Icon slot support
- Custom animated loading spinner

### ✅ UICheckbox
- Gradient-filled checkmark on selection
- Smooth check animation with pop effect
- Hover glow effect
- Rounded corners
- Disabled state styling

### ✅ UITextbox
- Clean, minimal design
- Focus ring with brand color
- Animated clear button
- Smooth transitions
- Enhanced placeholder styling

### ✅ UITextarea
- Consistent styling with UITextbox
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

### UIButton with Icon
```vue
<UIButton type="primary">
  <template #icon>
    <Icon name="mdi:check" />
  </template>
  Save Changes
</UIButton>
```

### UICheckbox
```vue
<UICheckbox v-model="accepted">
  I accept the terms and conditions
</UICheckbox>
```

### UITextbox with Clear
```vue
<UITextbox 
  v-model="searchQuery" 
  placeholder="Search..." 
  :showClear="true"
/>
```

### UITextarea
```vue
<UITextarea 
  v-model="description" 
  placeholder="Enter description..." 
  :rows="6"
/>
```

## Switching Templates

Edit `app.config.ts`:
```typescript
export default defineAppConfig({
  nuitoolkit: {
    activeTemplate: 'modern', // or 'default'
  },
})
```

Then restart your dev server.

## Next Components

Coming soon:
- UIRadiobox
- UICombobox
- UIDatatable
- UIModal
- UIPanel
- And more...
