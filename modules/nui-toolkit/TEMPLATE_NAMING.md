# Template Naming Convention

## File Structure

Template files are organized by template name in folders, with component files using just the component name:

```
templates/{templateName}/components/{ComponentName}/{ComponentName}.vue
```

### Examples

| Template Name (config) | File Path |
|------------------------|-----------|
| `modern` | `templates/modern/components/UIButton/UIButton.vue` |
| `dark` | `templates/dark/components/UIButton/UIButton.vue` |
| `minimal` | `templates/minimal/components/UIButton/UIButton.vue` |
| `my-custom-theme` | `templates/my-custom-theme/components/UIButton/UIButton.vue` |
| `dark-mode` | `templates/dark-mode/components/UIButton/UIButton.vue` |
| `glassmorphic` | `templates/glassmorphic/components/UIButton/UIButton.vue` |

**Note**: The template name is in the folder path, and components are organized in a `components/` subfolder!

### Complete Structure Example

For a template named `my-custom-theme`:

```
templates/my-custom-theme/
├── assets/ (shared styles/svgs)
└── components/
    └── UIButton/
        └── UIButton.vue
```

The component file is simply `UIButton.vue` - the template name comes from the folder!

### Configuration

In `app.config.ts`:

```typescript
export default defineAppConfig({
  nuitoolkit: {
    activeTemplate: 'my-custom-theme', // Will load from templates/my-custom-theme/components/
  },
})
```

### How It Works

1. **Template name from config**: `'my-custom-theme'`
2. **Resolve component**: The system dynamically imports the component from `~/templates/my-custom-theme/components/UIButton/UIButton.vue`

### No Hardcoding!

The component loader is fully parametric. You can create any template name you want:

- `activeTemplate: 'glassmorphic'` → loads `templates/glassmorphic/components/UIButton/UIButton.vue`
- `activeTemplate: 'retro'` → loads `templates/retro/components/UIButton/UIButton.vue`
- `activeTemplate: 'neon'` → loads `templates/neon/components/UIButton/UIButton.vue`

Just create the corresponding component file and it will work automatically!
